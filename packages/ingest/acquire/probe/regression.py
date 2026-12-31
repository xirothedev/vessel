"""PR 50 regression cases against the compiled worker acquisition client."""

import json

import yaml


def sidecar(run, origin, paths, calls):
    root = origin + "/1.2.3/"
    endpoint = "/v2/crawl/crawl-1"
    second = endpoint + "?skip=1"
    base = origin + endpoint

    def docs(mode="fire"):
        calls.clear()
        return run(origin, "docs_site", root, mode)

    def row(url, status=200):
        return {"markdown": url, "metadata": {"sourceURL": url, "statusCode": status}}

    def page(*rows, next_url=None):
        return {"status": "completed", "data": rows, "next": next_url}

    waiting = {
        "status": "scraping",
        "completed": 0,
        "total": 2,
        "data": [],
        "next": base + "?skip=0",
    }
    paths[endpoint] = waiting
    assert docs("fire_pending_cancel") == "cancelled:false"
    assert [call[0] for call in calls] == ["POST", "GET", "GET", "DELETE"]
    first = row(root.rstrip("/"))
    guide = row(root + "guide")
    progress = dict(waiting, completed=1, data=[first], next=origin + second)
    terminal = page(first, next_url=origin + second)
    polls = iter([waiting, waiting, progress, terminal])
    paths[endpoint] = lambda: next(polls)
    paths[second] = page(row(root), guide)
    paths["/v2/map"] = {
        "success": True,
        "links": [
            {"url": root},
            {"url": root + "guide/"},
            {"url": origin + "/1.2.30/"},
        ],
    }
    result = docs("fire_default")
    assert result["partial"] == "partial_failure" and result["attempts"] == 2
    assert result["warnings"] == ["coverage_unknown"]
    assert [r["text"] for r in result["records"]] == [root.rstrip("/"), root + "guide"]
    assert [c[1] for c in calls[2:]] == [endpoint] * 4 + [second, endpoint + "/errors"]
    paths[endpoint] = page(first, row(root + "other"))
    assert docs("fire_default")["partial"] == "partial_failure"
    paths[endpoint] = dict(page(first), total=2)
    assert docs()["partial"] == "partial_failure"
    paths[endpoint] = 503
    assert docs() == "upstream_busy:true"
    paths[endpoint] = page(row(root, 503), next_url=origin + second)
    paths[second] = page(row(root + "guide", 503))
    assert docs() == "upstream_busy:true"
    paths[second] = page(row(root + "guide", 404))
    assert docs() == "upstream_busy:true"
    paths[second] = page(guide)
    mixed = docs()
    assert mixed["partial"] == "partial_failure" and mixed["failures"] == 1
    assert [r["text"] for r in mixed["records"]] == [root + "guide"]
    paths[endpoint] = page(row(root, 404))
    assert docs() == "no_content:false"
    paths[endpoint] = page(first, row(root + "guide", 404))
    assert docs()["partial"] == "partial_failure"
    paths[endpoint] = terminal
    paths[second] = page(guide, next_url=base + "?skip=0")
    assert docs() == "invalid_continuation:false" and calls[-1][0] == "DELETE"
    paths[endpoint] = page(row(origin + "/1.2.30/"))
    assert docs() == "out_of_scope:false"


def navigation(run, origin, paths, calls):
    calls.clear()
    paths["/1.2.3/"] = (
        b'<nav><a href="private">Hidden</a><a href="private/two">Hidden</a>'
        b'<a href="guide?x=2">Boilerplate</a><a href="/1.2.3">Self</a></nav>'
        b"<p>Overview</p>"
    )
    paths["/1.2.3/guide"] = b"# Allowed"
    result = run(origin, "docs_site", origin + "/1.2.3/")
    assert [r["text"] for r in result["records"]] == ["Overview", "# Allowed"]
    assert result["partial"] == "partial_failure" and result["failures"] == 2
    assert [c[1] for c in calls if c[1] != "/robots.txt"] == ["/1.2.3/", "/1.2.3/guide"]


def operation_details(run, origin, paths):
    media = {"application/json": {"schema": {"$ref": "#/components/schemas/Pet"}}}
    op = {
        "tags": ["pets"],
        "deprecated": True,
        "operationId": "createPet",
        "requestBody": {"content": media},
        "responses": {
            "201": {"description": "created", "content": media},
            "default": {"$ref": "#/components/responses/Error"},
        },
    }
    spec = {
        "openapi": "3.0.3",
        "info": {"title": "Pets", "version": "1.2.3"},
        "paths": {"/pets": {"post": op}},
    }
    # Independent request/response mappings, without YAML anchors.
    quoted = yaml.safe_dump(json.loads(json.dumps(spec)))
    assert "'201':" in quoted
    paths["/quoted"] = quoted.encode()
    paths["/numeric"] = quoted.replace("'201':", "201:").encode()
    paths["/json"] = spec

    def record(path):
        return run(origin, "openapi", origin + path)["records"][0]

    original = record("/json")
    for path in ["/numeric", "/quoted", "/json"]:
        row = record(path)
        assert json.loads(row["details"]) == op
        assert row["source"] == origin + path + "#/paths/~1pets/post"
        for key in ["hash", "spec", "fingerprint", "chunk_fingerprint", "details"]:
            assert row[key] == original[key]
    op["operationId"] = "addPet"
    changed = record("/json")
    assert changed["fingerprint"] != original["fingerprint"]
    assert changed["chunk_fingerprint"] == original["chunk_fingerprint"]
    assert changed["spec"] != original["spec"]
    op["description"] = "x" * 262145
    assert run(origin, "openapi", origin + "/json") == "operation_limit:false"
