"""Release-probe regressions for PR 50's remaining crawl and metadata findings."""

import sys

from fixtures import TREE, service
from integration import run

ROOT = "/1.2.3/"
ENDPOINT = "/v2/crawl/crawl-1"
ERRORS = ENDPOINT + "/errors"


def row(root, name="", code=200, text=None):
    url = root + name
    return {
        "markdown": text if text is not None else "# " + (name or "Root"),
        "metadata": {"sourceURL": url, "statusCode": code},
    }


def crawl(paths, data, **fields):
    paths[ENDPOINT] = dict(status="completed", data=data, **fields)
    paths[ERRORS] = {"errors": [], "robotsBlocked": []}


def docs(origin, calls, mode="fire"):
    calls.clear()
    result = run(origin, "docs_site", origin + ROOT, mode)
    assert all(call[3] is None for call in calls)
    return result


def test_errors(origin, paths, calls):
    root = origin + ROOT
    crawl(paths, [row(root)], total=1, completed=1)
    paths[ERRORS] = {
        "errors": [
            {"url": root + "timeout", "error": "Request timed out"},
            {"url": root + "timeout/", "error": "Request timed out"},
            {"url": origin + "/1.2.30/", "error": "Timeout"},
        ],
        "robotsBlocked": [root + "private", root + "private/"],
    }
    result = docs(origin, calls)
    assert isinstance(result, dict)
    assert result["partial"] == "partial_failure"
    assert (result["attempts"], result["failures"]) == (3, 2)
    assert [r["text"] for r in result["records"]] == ["# Root"]
    assert "robots_denied" in result["warnings"]
    assert "upstream_busy" in result["warnings"]
    assert [c[:2] for c in calls] == [
        ("POST", "/v2/crawl"),
        ("GET", ENDPOINT),
        ("GET", ERRORS),
    ]
    # A failure present inline and in both error lists counts once per URL.
    paths[ENDPOINT]["data"].append(row(root, "timeout", 503))
    result = docs(origin, calls)
    assert (result["attempts"], result["failures"]) == (3, 2)
    crawl(paths, [], total=0, completed=0)
    paths[ERRORS]["errors"] = [{"url": root, "error": "Request timed out"}]
    assert docs(origin, calls) == "upstream_busy:true"
    paths[ERRORS] = {"errors": [], "robotsBlocked": [root]}
    assert docs(origin, calls) == "robots_denied:false"
    # Empty and unavailable coverage must never yield a usable successful run.
    paths[ERRORS] = 404
    assert docs(origin, calls) == "crawl_errors_unavailable:true"
    crawl(paths, [row(root)])
    paths[ERRORS] = 503
    result = docs(origin, calls)
    assert result["partial"] == "partial_failure"
    assert "crawl_errors_unavailable" in result["warnings"]
    assert result["attempts"] == 1 and result["failures"] == 0
    assert calls[-1][1] == ERRORS and not any(c[0] == "DELETE" for c in calls)
    paths[ERRORS] = {"errors": [], "robotsBlocked": []}
    result = docs(origin, calls)
    assert result["partial"] == "partial_failure"
    assert "coverage_unknown" in result["warnings"]
    # Even successful error enumeration cannot certify filtered provider failures.
    paths[ERRORS] = {
        "errors": [{"url": origin + "/2.0/", "error": "Timeout"}],
        "robotsBlocked": [origin + "/2.0/private"],
    }
    result = docs(origin, calls)
    assert result["attempts"] == 1 and result["failures"] == 0
    assert result["warnings"] == ["coverage_unknown"]


def test_active(origin, paths, calls):
    root = origin + ROOT
    rows = [row(root, str(n), text="# Same") for n in range(7)]
    crawl(paths, rows, total=10, completed=7)
    paths[ENDPOINT]["status"] = "scraping"
    paths[ENDPOINT]["next"] = origin + ENDPOINT + "?skip=0"
    result = docs(origin, calls)
    assert isinstance(result, dict)
    assert (result["attempts"], result["duplicates"], result["failures"]) == (6, 5, 0)
    assert len(result["records"]) == 1 and result["records"][0]["text"] == "# Same"
    assert result["partial"] == "profile_early_stop" and result["warnings"] == [
        "saturation"
    ]
    assert [c[0] for c in calls] == ["POST", "GET", "DELETE"]
    assert result["requests"] == len(calls)
    # Two successes then two consecutive failures; three later rows stay unused.
    rows = [row(root, str(n), 503 if n in (2, 3) else 200) for n in range(7)]
    paths[ENDPOINT]["data"] = rows
    result = docs(origin, calls)
    assert (result["attempts"], result["failures"], result["duplicates"]) == (4, 2, 0)
    assert [r["text"] for r in result["records"]] == ["# 0", "# 1"]
    assert result["partial"] == "partial_failure"
    assert [c[0] for c in calls] == ["POST", "GET", "DELETE"]
    # Quick cap with distinct bodies while the crawl remains active.
    paths[ENDPOINT].update(data=[row(root, str(n)) for n in range(11)], total=12)
    result = docs(origin, calls)
    assert result["attempts"] == len(result["records"]) == 10
    assert result["warnings"] == ["page_limit"]
    assert [c[0] for c in calls] == ["POST", "GET", "DELETE"]
    # Repeated active snapshots retain rows once and remain lease checkpoints.
    active = {
        "status": "scraping",
        "data": [row(root)],
        "total": 2,
        "next": origin + ENDPOINT + "?skip=0",
    }
    terminal = dict(
        active, status="completed", data=[row(root), row(root, "guide")], next=None
    )
    polls = iter([active, active, terminal])
    paths[ENDPOINT] = lambda: next(polls)
    result = docs(origin, calls)
    assert result["attempts"] == len(result["records"]) == 2
    assert result["duplicates"] == result["failures"] == 0
    assert [c[1] for c in calls] == ["/v2/crawl", ENDPOINT, ENDPOINT, ENDPOINT, ERRORS]


def test_paging(origin, paths, calls):
    root = origin + ROOT
    second = ENDPOINT + "?skip=1"
    for data in ([], [row(root)]):
        crawl(paths, [row(root)], total=1, next=origin + second)
        paths[second] = {
            "status": "completed",
            "data": data,
            "next": "https://invalid.example/unused",
        }
        result = docs(origin, calls)
        assert isinstance(result, dict) and result["attempts"] == 1
        assert [r["text"] for r in result["records"]] == ["# Root"]
        assert [c[1] for c in calls] == ["/v2/crawl", ENDPOINT, second, ERRORS]
    # Advancing cursors remain mandatory when there are new terminal rows.
    paths[second] = {
        "status": "completed",
        "data": [row(root, "guide")],
        "next": origin + ENDPOINT + "?skip=0",
    }
    assert docs(origin, calls) == "invalid_continuation:false"
    assert sum(c[0] == "DELETE" for c in calls) == 1


def test_navigation(origin, paths, calls):
    root = origin + ROOT
    original = b'<nav><a href="private">Blocked</a><a href="guide">Guide</a>'
    original += b'<a href="guide?x=1">Duplicate</a><a href="/1.2.30/">Other</a></nav>'
    for prefix in (b"", b"<title>Navigation only</title>"):
        paths[ROOT] = prefix + original
        paths[ROOT + "guide"] = b"# Usable guide"
        result = docs(origin, calls, "normal")
        assert isinstance(result, dict) and len(result["records"]) == 1
        assert result["records"][0]["text"] == "# Usable guide"
        assert result["records"][0]["path"] == root + "guide"
        assert result["attempts"] == 3 and result["failures"] == 1
        assert [c[1] for c in calls] == [
            "/robots.txt",
            ROOT,
            "/robots.txt",
            "/robots.txt",
            ROOT + "guide",
        ]
    paths[ROOT] = b"<title>Empty</title>"
    assert docs(origin, calls, "normal") == "no_content:false"
    paths[ROOT] = original
    assert docs(origin, calls, "cap") == "no_content:false"
    paths[ROOT] = b'<nav><a href="/1.2.30/">Other</a></nav>'
    assert docs(origin, calls, "normal") == "no_content:false"


def test_modes(origin, paths, calls):
    tree = paths["/repos/org/demo/git/trees/" + TREE + "?recursive=1"]
    regular = next(r for r in tree["tree"] if r["path"] == "src/main.ts")
    executable = dict(regular, path="src/run.ts", mode="100755")
    tree["tree"].append(executable)
    calls.clear()
    result = run(origin, "git", "org/demo", version="v1")
    records = {r["path"]: r for r in result["records"]}
    first, second = records["src/main.ts"], records["src/run.ts"]
    assert first["mode"] == "100644" and second["mode"] == "100755"
    assert first["text"] == second["text"] == "export const result = 2"
    assert first["blob"] == second["blob"] and first["hash"] == second["hash"]
    assert first["source"].endswith("/src/main.ts")
    assert second["source"].endswith("/src/run.ts")
    assert result["requests"] == len(calls) == 10
    assert calls[0][1].endswith("/commits/v1")
    assert calls[1][1].endswith(TREE + "?recursive=1")
    assert all(r["mode"] in ("100644", "100755") for r in records.values())
    # A mode-only change on the same path must not invent a new blob/content hash.
    regular["mode"] = "100755"
    changed = run(origin, "git", "org/demo", version="v1")
    same_path = next(r for r in changed["records"] if r["path"] == "src/main.ts")
    assert same_path["mode"] == "100755"
    assert same_path["blob"] == first["blob"] and same_path["hash"] == first["hash"]


if __name__ == "__main__":
    failures = []
    for test in (test_errors, test_active, test_paging, test_navigation, test_modes):
        with service() as (origin, paths, calls):
            try:
                test(origin, paths, calls)
                print("PASS", test.__name__)
            except (AssertionError, KeyError, TypeError) as error:
                failures.append(test.__name__)
                print("FAIL", test.__name__, type(error).__name__)
    sys.exit(bool(failures))
