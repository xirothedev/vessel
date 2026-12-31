"""Release-boundary regressions for PR 50's two 828b8da review findings."""

import sys

from fixtures import service
from outcomes import ENDPOINT, ERRORS, ROOT, crawl, docs, row


def navigation(origin, paths, calls, status, missing_first):
    names = ("missing", "guide") if missing_first else ("guide", "missing")
    links = "".join(f'<a href="{name}">{name}</a>' for name in names)
    paths[ROOT] = ("<title>Index</title><nav>" + links + "</nav>").encode()
    paths[ROOT + "missing"] = status
    paths[ROOT + "guide"] = b"# Usable sibling"
    result = docs(origin, calls, "normal")
    assert isinstance(result, dict), result
    assert [r["text"] for r in result["records"]] == ["# Usable sibling"]
    record = result["records"][0]
    assert record["path"] == record["source"] == origin + ROOT + "guide"
    assert record["title"] == ROOT + "guide" and record["mode"] == ""
    assert record["etag"] == '"fixture"' and len(record["hash"]) == 64
    assert (result["attempts"], result["failures"], result["duplicates"]) == (3, 1, 0)
    assert result["partial"] == "partial_failure"
    assert result["warnings"] == ["partial_failure"]
    expected = ["/robots.txt", ROOT]
    for name in names:
        expected.extend(["/robots.txt", ROOT + name])
    assert [c[1] for c in calls] == expected
    assert all(c[0] == "GET" for c in calls)
    assert result["requests"] == len(calls) == 6
    assert 0 < result["bytes"] < 1048576


def unusable(origin, paths, calls, status):
    paths[ROOT] = b'<nav><a href="missing">Missing</a><a href="guide">Guide</a></nav>'
    paths[ROOT + "missing"] = status
    paths[ROOT + "guide"] = b"<title>No content</title>"
    result = docs(origin, calls, "normal")
    assert result == "no_content:false", result
    assert [c[1] for c in calls] == [
        "/robots.txt",
        ROOT,
        "/robots.txt",
        ROOT + "missing",
        "/robots.txt",
        ROOT + "guide",
    ]
    # The same HTTP failure at the root must still fail immediately.
    paths[ROOT] = status
    result = docs(origin, calls, "normal")
    expected = "source_missing:false" if status == 404 else "upstream_busy:true"
    assert result == expected, result
    assert [c[1] for c in calls] == ["/robots.txt", ROOT]


def capped_errors(origin, paths, calls, inline):
    root = origin + ROOT
    successes = [row(root, str(n)) for n in range(9 if inline else 10)]
    data = successes + ([row(root, "timeout", 503)] if inline else [])
    crawl(paths, data, total=len(successes), completed=len(successes))
    paths[ERRORS] = {
        "errors": [
            {"url": root + "timeout", "error": "Request timed out"},
            {"url": root + "timeout/", "error": "Request timed out"},
            {"url": origin + "/1.2.30/timeout", "error": "Request timed out"},
        ],
        "robotsBlocked": [root + "private", root + "private/", root + "timeout"],
    }
    result = docs(origin, calls)
    assert isinstance(result, dict), result
    assert [c[:2] for c in calls] == [
        ("POST", "/v2/crawl"),
        ("GET", ENDPOINT),
        ("GET", ERRORS),
    ]
    assert calls[0][2]["limit"] == 10
    assert [r["text"] for r in result["records"]] == [r["markdown"] for r in successes]
    assert [r["source"] for r in result["records"]] == [
        r["metadata"]["sourceURL"] for r in successes
    ]
    assert len({r["hash"] for r in result["records"]}) == len(successes)
    assert result["duplicates"] == 0
    counters = (result["attempts"], result["failures"])
    assert counters == (len(successes) + 2, 2), counters
    assert result["partial"] == "partial_failure"
    warnings = ["partial_failure"] if inline else []
    warnings.extend(["upstream_busy", "robots_denied", "partial_failure"])
    assert result["warnings"] == warnings, result["warnings"]
    assert result["requests"] == len(calls) == 3
    assert 0 < result["bytes"] < 1048576


if __name__ == "__main__":
    cases = (
        [
            (f"navigation_{status}_{order}", navigation, (status, order))
            for status in (404, 503)
            for order in (True, False)
        ]
        + [(f"unusable_{status}", unusable, (status,)) for status in (404, 503)]
        + [
            (f"capped_errors_inline_{inline}", capped_errors, (inline,))
            for inline in (False, True)
        ]
    )
    failed = []
    for name, test, args in cases:
        with service() as (origin, paths, calls):
            try:
                test(origin, paths, calls, *args)
                print("PASS", name, flush=True)
            except (AssertionError, KeyError, TypeError) as error:
                failed.append(name)
                print("FAIL", name, type(error).__name__, str(error), flush=True)
    sys.exit(bool(failed))
