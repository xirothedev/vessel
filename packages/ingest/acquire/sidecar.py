import re
import time
from urllib.parse import urlsplit

from crawl_results import consume, errors
from docs_site import EXCLUDE, eligible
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
    if state.get("phase") == "errors":
        errors(ctx, root, endpoint)
        return
    time.sleep(1)
    result = ctx.api(state.get("next", endpoint), sidecar=True)
    status = result["status"]
    require(status in ("scraping", "completed", "failed", "cancelled"))
    ctx.out["active"] = job
    state["total"] = max(state.get("total", 0), result.get("total", 0))
    active = status == "scraping"
    novel, stopped = consume(ctx, root, result["data"], active)
    if stopped:
        if not state.get("hashes") and state.get("transient"):
            raise Failure("upstream_busy", True)
        return
    # Poll pending snapshots at the base URL; repeated next offsets are normal.
    if active:
        ctx.more()
        return
    following = result.get("next")
    # Empty or repeated terminal pages end paging before inspecting an unused URL.
    if following and novel:
        match = re.fullmatch(
            re.escape(endpoint) + r"\?skip=([0-9]+)(?:&limit=[0-9]+)?", following
        )
        if match is None:
            raise Failure("invalid_continuation")
        offset = int(match[1])
        require(
            state.get("offset", 0) < offset <= ctx.job["pages"], "invalid_continuation"
        )
        ctx.more(next=following, offset=offset)
        return
    # The provider excludes failed pages from total. Reconcile errors separately
    # so prior rows survive an unavailable endpoint and callers get a checkpoint.
    missing = set(state.get("discovered", [])) - set(state["seen"])
    state["incomplete"] = bool(
        missing or state["total"] > len(state["seen"]) or status != "completed"
    )
    if status != "completed":
        state["transient"] = True
    ctx.out["active"] = ""
    ctx.more(phase="errors")
