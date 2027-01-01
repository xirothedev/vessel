"""Run with /usr/bin/python3 -B integration.py /absolute/path/to/release-probe."""

import json
import subprocess
import sys
from pathlib import Path

from fixtures import COMMIT, DATE, service
from regression import navigation, operation_details, sidecar


def run(origin, kind, path, mode="normal", version="1.2.3"):
    helper = Path(__file__).resolve().parent.parent
    args = [sys.argv[1], str(helper), origin, kind, path, version, mode]
    result = subprocess.run(
        args, check=True, timeout=25, capture_output=True, text=True, env={}
    )
    assert not result.stderr
    if result.stdout.startswith("{"):
        return json.loads(result.stdout)
    return result.stdout


def packages(origin, paths, calls):
    def npm(**kwargs):
        return run(origin, "registry", "npm/demo", **kwargs)

    report = npm()
    assert (
        report["version"] == "1.2.3"
        and report["date"] == DATE
        and report["precision"] == "timestamp"
    )
    assert report["date_source"] == "npm.time" and report["requests"] == 2
    assert (
        report["records"][0]["text"] == "# Exact release"
        and len(report["records"]) == 1
    )
    assert (
        report["relations"][0]["target"] == "other"
        and report["relations"][0]["specifier"] == "^2"
    )
    assert npm(version="0.0.0") == "release_missing:false"
    release = paths["/demo"]["versions"]["1.2.3"]
    release.update(
        dependencies={"alias": "npm:real@^1", "override": "npm:ignored@^2"},
        optionalDependencies={"override": "npm:@org/real@1.2.3"},
        peerDependencies={"@scope/peer": "npm:@org/peer@^3"},
        devDependencies={"tool": "1.2.3"},
        engines={"node": ">=22"},
    )
    edges = npm()["relations"]
    assert [(e["kind"], e["declared"], e["target"], e["specifier"]) for e in edges] == [
        ("dependency", "alias", "real", "npm:real@^1"),
        ("dev", "tool", "tool", "1.2.3"),
        ("optional", "override", "@org/real", "npm:@org/real@1.2.3"),
        ("peer", "@scope/peer", "@org/peer", "npm:@org/peer@^3"),
        ("runtime", "node", "node", ">=22"),
    ]
    assert all("#/versions/1.2.3/" in e["evidence"] for e in edges)
    paths["/demo"]["time"] = {}
    assert npm()["date"] == ""
    release["dependencies"]["alias"] = "npm:@scope/"
    assert npm() == "invalid_relation:false"
    del release["dependencies"]["alias"]
    assert npm(mode="production") == "https_required:false"
    paths["/demo.tgz"] = b"wrong"
    assert npm() == "archive_integrity:false"
    result = run(origin, "git", "https://github.com/org/demo#v1", version="v1")
    assert result["commit"] == COMMIT and result["date_source"] == "git.commit"
    rows = {r["path"]: r for r in result["records"]}
    assert rows["README.md"]["text"] == "# Git guide"
    assert (
        rows["src/main.ts"]["language"] == "typescript"
        and COMMIT in rows["src/main.ts"]["source"]
    )
    assert (
        rows["vendor/x.ts"]["unindexed"] == "vendor" and not rows["vendor/x.ts"]["text"]
    )
    assert rows["image.bin"]["unindexed"] == "binary"
    assert rows["src/data.ts"]["has_nul"] and rows["src/data.ts"]["size"] == 3
    assert rows["src/data.ts"]["unindexed"] == "binary"
    assert rows["src/client.ts"]["unindexed"] == "generated"
    assert rows["src/client.ts"]["skipped_content"].startswith("// @generated\r\n")
    assert rows["src/late.ts"]["text"].encode().index(b"DO NOT EDIT") == 433
    assert rows["src/large.ts"]["unindexed"] == "oversized"
    assert rows["src/large.ts"]["size"] == 1048577
    assert len({r["blob"] for r in rows.values()}) == len(rows)
    assert len({r["hash"] for r in rows.values()}) == len(rows)
    assert not any(c[1].endswith(rows["src/large.ts"]["blob"]) for c in calls)
    assert all(call[3] is None for call in calls)


def specs(origin, paths):
    def spec(path, **kwargs):
        return run(origin, "openapi", origin + path, **kwargs)

    first = spec("/spec.json")
    second = spec("/spec.yaml")
    row = first["records"][0]
    assert row["hash"] == second["records"][0]["hash"] and len(row["hash"]) == 64
    assert row["spec"] == second["records"][0]["spec"] and len(row["fingerprint"]) == 64
    assert (
        "GET /pets" in row["text"]
        and "listPets" in row["text"]
        and "query:page" in row["text"]
    )
    assert row["source"].endswith("#/paths/~1pets/get") and row["etag"] == '"fixture"'
    assert not first["date"] and first["requests"] == 1
    assert spec("/spec.yaml", version="1.2.4") == "version_mismatch:false"
    assert spec("/empty") == "invalid_response:false"
    paths["/bad.yaml"] = b"openapi: ["
    assert spec("/bad.yaml") == "invalid_yaml:false"
    paths["/none"] = {"openapi": "3.1.0", "info": {"version": "1.2.3"}, "paths": {}}
    assert spec("/none") == "no_content:false"
    assert spec("/missing") == "source_missing:false"
    assert spec("/spec.json", mode="tiny") == "byte_limit:false"
    paths["/busy"] = 503
    paths["/moved"] = 302
    assert spec("/busy") == "upstream_busy:true"
    assert spec("/moved") == "redirect_denied:false"
    assert (
        run(origin, "openapi", "https://invalid.example/spec") == "origin_denied:false"
    )


def pages(origin, paths, calls):
    def docs(mode="normal", suffix=""):
        return run(origin, "docs_site", origin + "/1.2.3/" + suffix, mode)

    calls.clear()
    report = docs()
    assert report["requests"] == 4 and report["partial"] == "none"
    assert [call[1] for call in calls] == [
        "/robots.txt",
        "/1.2.3/",
        "/robots.txt",
        "/1.2.3/guide",
    ]
    assert (
        "ignored" not in report["records"][0]["text"]
        and report["records"][0]["title"] == "Intro"
    )
    assert "Install it" in report["records"][1]["text"]
    assert docs("cap")["partial"] == "profile_early_stop"
    assert docs("deep") == docs("wide") == "invalid_profile:false"
    assert docs(suffix="private") == "robots_denied:false"
    assert docs("timeout") == "timeout:true"
    assert docs("fire_missing") == "configure_firecrawl:false"
    assert (
        run(origin, "docs_site", origin + "/1.2.30/") == "version_prefix_required:false"
    )
    calls.clear()
    result = docs("fire")
    assert [row["text"] for row in result["records"]] == ["# Sidecar", "# Page two"]
    assert len(calls) == 4 and calls[0][0] == "POST" and calls[2][1].endswith("?skip=1")
    assert calls[3][1].endswith("/errors")
    assert result["partial"] == "partial_failure"
    assert result["warnings"] == ["coverage_unknown"]
    payload = calls[0][2]
    assert (
        payload["limit"] == 10
        and payload["maxDiscoveryDepth"] == 1
        and not payload["ignoreRobotsTxt"]
    )
    assert docs("fire_cancel") == "cancelled:false" and calls[-1][:2] == (
        "DELETE",
        "/v2/crawl/crawl-1",
    )
    paths["/v2/map"] = {"success": True, "links": [{"url": origin + "/1.2.3/guide"}]}
    calls.clear()
    assert docs("fire_default")["requests"] == 5
    assert calls[0][1] == "/v2/map" and calls[0][2]["sitemap"] == "only"
    assert calls[1][2]["limit"] == 100 and calls[1][2]["maxDiscoveryDepth"] == 2
    paths["/1.2.3/guide"] = paths["/1.2.3/"]
    duplicate = docs()
    assert duplicate["duplicates"] == 1 and len(duplicate["records"]) == 1
    paths["/1.2.3/guide"] = 503
    assert docs()["partial"] == "partial_failure"
    paths["/v2/crawl/crawl-1"]["next"] = "https://invalid.example/next"
    assert docs("fire") == "invalid_continuation:false" and calls[-1][0] == "DELETE"
    assert all(call[3] is None for call in calls)


if __name__ == "__main__":
    with service() as (base, routes, log):
        packages(base, routes, log)
        specs(base, routes)
        pages(base, routes, log)
        navigation(run, base, routes, log)
        sidecar(run, base, routes, log)
        operation_details(run, base, routes)
        print(
            "PASS npm, GitHub, OpenAPI JSON/YAML, direct docs, Firecrawl v2, limits and cancellation"
        )
