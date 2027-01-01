"""Bounded stable crawl samples and terminal failure reconciliation."""

import http.client

from docs_site import eligible, record
from transport import Failure, require, transient_status


def failed(ctx, url, *, retry=False, robots=False):
    state = ctx.state
    key = url.rstrip("/")
    failures = state.setdefault("failed_urls", [])
    state["transient"] = state.get("transient", False) or retry
    state["robots"] = state.get("robots", False) or robots
    ctx.out["warning"] = "partial_failure"
    if key in failures:
        return
    seen = state["seen"]
    if key not in seen:
        # Endpoint failures are already observed, not new content admissions.
        # consume() bounds samples; errors() bounds terminal failure enumeration.
        seen.append(key)
        ctx.out["attempts"] += 1
    failures.append(key)
    state["consecutive"] = state.get("consecutive", 0) + 1
    ctx.out["failures"] += 1


def stop(ctx, pending):
    state = ctx.state
    count = len(state["seen"])
    if not pending:
        return False
    if count >= ctx.job["pages"]:
        ctx.out["warning"] = "page_limit"
    elif count >= 4 and (
        state.get("consecutive", 0) >= 2
        or len(state.get("failed_urls", [])) * 2 >= count
    ):
        ctx.out["warning"] = "partial_failure"
    elif count >= 6 and len(state.get("hashes", [])) * 2 <= count:
        ctx.out["warning"] = "saturation"
    else:
        return False
    return True


def consume(ctx, root, rows, active):
    state = ctx.state
    require(isinstance(rows, list))
    # Terminal page novelty is separate from stable samples seen while active.
    paged = state.setdefault("paged", [])
    new_page = False
    for index, row in enumerate(rows):
        meta = row["metadata"]
        url = meta["sourceURL"]
        require(
            eligible(root, url) and eligible(root, meta.get("url", url)), "out_of_scope"
        )
        key = url.rstrip("/")
        if not active and key not in paged:
            paged.append(key)
            new_page = True
        if key in state["seen"]:
            continue
        if len(state["seen"]) >= ctx.job["pages"]:
            ctx.out["warning"] = "page_limit"
            return new_page, True
        state["seen"].append(key)
        ctx.out["attempts"] += 1
        code = meta.get("statusCode", 200)
        if code != 200 or not (row.get("markdown") or "").strip():
            failed(ctx, url, retry=transient_status(code))
        else:
            ctx.etag = ctx.modified = ""
            record(ctx, url, meta.get("title") or url, row["markdown"])
            state["consecutive"] = 0
        pending = active or index + 1 < len(rows)
        if stop(ctx, pending):
            return new_page, True
    return new_page, False


def errors(ctx, root, endpoint):
    try:
        result = ctx.api(endpoint + "/errors", sidecar=True, limit=1048576)
        require(isinstance(result.get("errors"), list))
        require(isinstance(result.get("robotsBlocked"), list))
        require(len(result["errors"]) + len(result["robotsBlocked"]) <= 10000)
        for row in result["errors"]:
            url = row["url"]
            if eligible(root, url):
                # The published v2 schema has no typed source status here.
                # Scraper failures are retried by queue policy, not in this step.
                failed(ctx, url, retry=True)
        for url in result["robotsBlocked"]:
            if eligible(root, url):
                failed(ctx, url, robots=True)
    except (
        Failure,
        OSError,
        http.client.HTTPException,
        ValueError,
        KeyError,
        TypeError,
    ) as error:
        if isinstance(error, Failure) and error.code == "byte_limit":
            raise
        raise Failure("crawl_errors_unavailable", True) from None
    if state := ctx.state:
        if state.get("transient"):
            if not state.get("hashes"):
                raise Failure("upstream_busy", True)
            ctx.out["notices"].append("upstream_busy")
        if state.get("robots"):
            if not state.get("hashes"):
                raise Failure("robots_denied")
            ctx.out["notices"].append("robots_denied")
        if state.get("failed_urls") or state.get("incomplete"):
            ctx.out["warning"] = "partial_failure"
        else:
            # Official v2 docs explicitly allow filtered internal failures.
            ctx.out["warning"] = "coverage_unknown"
