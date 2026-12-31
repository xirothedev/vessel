"""Stable active samples, bounded errors and usable-result release checks."""

import sys

from fixtures import service
from integration import run
from outcomes import ENDPOINT, ERRORS, ROOT, crawl, docs, row


def active(origin, paths, calls):
    root = origin + ROOT
    paths["DELETE " + ENDPOINT] = {"success": True}
    rows = [row(root, str(n), text="# Same") for n in range(7)]
    snapshots = iter([rows[:2], rows[:2], rows[:4], rows])
    paths[ENDPOINT] = lambda: {
        "status": "scraping",
        "total": 10,
        "data": next(snapshots),
    }
    result = docs(origin, calls)
    assert (result["attempts"], result["duplicates"], result["failures"]) == (6, 5, 0)
    assert len(result["records"]) == 1 and result["warnings"] == ["saturation"]
    assert [c[0] for c in calls] == ["POST", "GET", "GET", "GET", "GET", "DELETE"]
    assert result["requests"] == 6
    rows = [row(root, str(n), 503 if n in (2, 3) else 200) for n in range(7)]
    snapshots = iter([rows[:3], rows[:3], rows])
    paths[ENDPOINT] = lambda: {
        "status": "scraping",
        "total": 10,
        "data": next(snapshots),
    }
    result = docs(origin, calls)
    assert (result["attempts"], result["failures"]) == (4, 2)
    assert result["partial"] == "partial_failure"
    assert [r["text"] for r in result["records"]] == ["# 0", "# 1"]
    assert [c[0] for c in calls] == ["POST", "GET", "GET", "GET", "DELETE"]
    assert result["requests"] == 5
    # A pending useful row cannot turn lease loss into successful partial completion.
    paths[ENDPOINT] = {"status": "scraping", "total": 3, "data": [row(root)]}
    calls.clear()
    assert run(origin, "docs_site", root, "fire_pending_cancel") == "cancelled:false"
    assert [c[0] for c in calls] == ["POST", "GET", "GET", "DELETE"]


def accounting(origin, paths, calls):
    root = origin + ROOT
    # Status counters vary independently of the dedicated error list.
    for total in (0, 1, 2):
        crawl(paths, [row(root)], total=total)
        paths[ERRORS] = {
            "errors": [{"url": root + "timeout", "error": "Timeout"}],
            "robotsBlocked": [],
        }
        result = docs(origin, calls)
        assert (result["attempts"], result["failures"]) == (2, 1)
        assert result["partial"] == "partial_failure"
        assert result["warnings"] == ["upstream_busy", "partial_failure"]
        assert result["requests"] == len(calls) == 3
    paths[ERRORS] = {"errors": [], "robotsBlocked": [root + "private"]}
    result = docs(origin, calls)
    assert result["warnings"] == ["robots_denied", "partial_failure"]
    assert (result["attempts"], result["failures"]) == (2, 1)
    # Malformed/unavailable endpoint coverage is retryable, not complete or robots.
    unavailable: tuple[object, ...] = (404, 503, b"not JSON", {"errors": []})
    for payload in unavailable:
        paths[ERRORS] = payload
        result = docs(origin, calls)
        assert result["partial"] == "partial_failure"
        assert result["warnings"] == ["crawl_errors_unavailable"]
        assert result["failures"] == 0
        assert [c[0] for c in calls] == ["POST", "GET", "GET"]
    # Per-response and cumulative budgets still bound failure enumeration.
    paths[ERRORS] = {"errors": [], "robotsBlocked": [], "extra": "x" * 3000}
    calls.clear()
    result = run(origin, "docs_site", root, "fire_budget")
    assert result["warnings"] == ["byte_limit"]
    assert result["partial"] == "profile_early_stop" and len(result["records"]) == 1
    assert result["bytes"] <= 2048 and result["requests"] == len(calls) == 3
    crawl(paths, [], total=0)
    assert docs(origin, calls) == "no_content:false"
    for status in ("failed", "cancelled"):
        paths[ENDPOINT].update(status=status, data=[row(root)])
        result = docs(origin, calls)
        assert result["warnings"] == ["upstream_busy", "partial_failure"]
        assert result["partial"] == "partial_failure" and len(result["records"]) == 1
        assert [c[0] for c in calls] == ["POST", "GET", "GET"]
        paths[ENDPOINT]["data"] = []
        assert docs(origin, calls) == "upstream_busy:true"


if __name__ == "__main__":
    for test in (active, accounting):
        with service() as (origin, paths, calls):
            test(origin, paths, calls)
            print("PASS", test.__name__)
    sys.exit(0)
