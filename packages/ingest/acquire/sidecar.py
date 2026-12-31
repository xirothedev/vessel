import re
import time
from urllib.parse import urlsplit

from docs_site import EXCLUDE, eligible, record
from transport import Failure, connection, require


def crawl(ctx, root):
    base = ctx.cfg["firecrawl"] + "/v2/crawl"
    state = ctx.state
    if "job" not in state:
        # Check the public origin locally too. The sidecar enforces egress at fetch time.
        connection(urlsplit(root), ctx.cfg["test_loopback"], False).close()
        if not state and ctx.job["profile"] == "default":
            result = ctx.api(
                ctx.cfg["firecrawl"] + "/v2/map",
                method="POST",
                sidecar=True,
                payload={
                    "url": root,
                    "sitemap": "only",
                    "includeSubdomains": False,
                    "ignoreQueryParameters": True,
                    "limit": ctx.job["pages"],
                },
            )
            require(result["success"] is True, "map_rejected")
            candidates = {
                link["url"].rstrip("/")
                for link in result["links"]
                if eligible(root, link["url"])
            }
            ctx.more(discovered=len(candidates))
            return
        prefix = re.escape(urlsplit(root).path.rstrip("/"))
        payload = {
            "url": root,
            "limit": ctx.job["pages"],
            "maxDiscoveryDepth": ctx.job["depth"],
            "includePaths": ["^" + prefix + "(/|$)"],
            "excludePaths": [EXCLUDE.removeprefix("(?i)")],
            "sitemap": "skip" if ctx.job["profile"] == "quick" else "include",
            "ignoreQueryParameters": True,
            "crawlEntireDomain": False,
            "allowExternalLinks": False,
            "allowSubdomains": False,
            "ignoreRobotsTxt": False,
            "maxConcurrency": 1,
            "delay": 1,
            "scrapeOptions": {
                "formats": ["markdown", "links"],
                "onlyMainContent": True,
                "timeout": 20000,
            },
        }
        result = ctx.api(base, method="POST", payload=payload, sidecar=True)
        require(
            result["success"] is True
            and re.fullmatch("[a-zA-Z0-9_-]{1,100}", result["id"]),
            "crawl_rejected",
        )
        ctx.out["active"] = result["id"]
        ctx.more(job=result["id"], seen=[])
        return
    job = state["job"]
    endpoint = base + "/" + job
    time.sleep(1)
    result = ctx.api(state.get("next", endpoint), sidecar=True)
    status = result["status"]
    if status in ("failed", "cancelled"):
        raise Failure("crawl_failed", True)
    require(status in ("scraping", "completed"))
    ctx.out["active"] = job
    seen = state["seen"]
    for row in result["data"]:
        meta = row["metadata"]
        url = meta["sourceURL"]
        require(
            eligible(root, url) and eligible(root, meta.get("url", url)), "out_of_scope"
        )
        if url.rstrip("/") in seen:
            continue
        if len(seen) >= ctx.job["pages"]:
            ctx.out["warning"] = "page_limit"
            return
        seen.append(url.rstrip("/"))
        ctx.out["attempts"] += 1
        if meta.get("statusCode", 200) != 200 or not row.get("markdown", "").strip():
            ctx.out.update(failures=ctx.out["failures"] + 1, warning="partial_failure")
            state["failed"] = state.get("failed", 0) + 1
            continue
        # Response headers belong to the status endpoint, not the source.
        ctx.etag = ctx.modified = ""
        record(ctx, url, meta.get("title") or url, row["markdown"])
    following = result.get("next")
    pending = (
        following
        or status == "scraping"
        or state.get("discovered", 0) > len(seen)
        or result.get("total", 0) > len(seen)
    )
    if len(seen) >= ctx.job["pages"] and pending:
        ctx.out["warning"] = "page_limit"
    elif len(seen) >= 4 and state.get("failed", 0) * 2 >= len(seen):
        ctx.out["warning"] = "partial_failure"
    elif pending and len(seen) >= 6 and len(state.get("hashes", [])) * 2 <= len(seen):
        ctx.out["warning"] = "saturation"
    elif following:
        require(
            re.fullmatch(re.escape(endpoint) + r"\?skip=\d+(?:&limit=\d+)?", following)
            and following != state.get("next"),
            "invalid_continuation",
        )
        ctx.more(next=following)
    elif status == "scraping":
        ctx.more(next=endpoint)
    else:
        ctx.out["active"] = ""
        if pending:
            ctx.out["warning"] = "partial_failure"
