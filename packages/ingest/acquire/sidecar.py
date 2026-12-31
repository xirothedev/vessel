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
            require(len(candidates) <= ctx.job["pages"], "map_limit")
            ctx.more(discovered=sorted(candidates))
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
    ctx.out["active"] = job
    # Pending snapshots can repeat an offset. Page only the terminal snapshot.
    state["total"] = max(state.get("total", 0), result.get("total", 0))
    if status == "scraping" and "next" not in state:
        ctx.more()
        return
    require(status == "completed" and isinstance(result["data"], list))
    seen = state["seen"]
    overflow = False
    for row in result["data"]:
        meta = row["metadata"]
        url = meta["sourceURL"]
        require(
            eligible(root, url) and eligible(root, meta.get("url", url)), "out_of_scope"
        )
        if url.rstrip("/") in seen:
            continue
        if len(seen) >= ctx.job["pages"]:
            overflow = True
            break
        seen.append(url.rstrip("/"))
        ctx.out["attempts"] += 1
        code = meta.get("statusCode", 200)
        if code != 200 or not (row.get("markdown") or "").strip():
            if code in (408, 425, 429) or code >= 500:
                state["transient"] = True
            ctx.out.update(failures=ctx.out["failures"] + 1, warning="partial_failure")
            state["failed"] = state.get("failed", 0) + 1
            continue
        # Response headers belong to the status endpoint, not the source.
        ctx.etag = ctx.modified = ""
        record(ctx, url, meta.get("title") or url, row["markdown"])
    following = result.get("next")
    missing = set(state.get("discovered", [])) - set(seen)
    pending = overflow or following or missing or state["total"] > len(seen)
    if not following:
        ctx.out["active"] = ""
    if len(seen) >= ctx.job["pages"] and pending:
        ctx.out["warning"] = "page_limit"
    elif (pending and not following) or (
        len(seen) >= 4 and state.get("failed", 0) * 2 >= len(seen)
    ):
        ctx.out["warning"] = "partial_failure"
    elif pending and len(seen) >= 6 and len(state.get("hashes", [])) * 2 <= len(seen):
        ctx.out["warning"] = "saturation"
    elif following:
        match = re.fullmatch(
            re.escape(endpoint) + r"\?skip=([0-9]+)(?:&limit=[0-9]+)?", following
        )
        if not match or not result["data"]:
            raise Failure("invalid_continuation")
        offset = int(match[1])
        require(
            state.get("offset", 0) < offset <= ctx.job["pages"], "invalid_continuation"
        )
        ctx.more(next=following, offset=offset)
        return
    if not state.get("hashes") and state.get("transient"):
        raise Failure("upstream_busy", True)
