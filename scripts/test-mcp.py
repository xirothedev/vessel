"""Loopback and stdio tests. Pass private API, MCP and seed binary paths in order."""

import json
import os
import runpy
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
from pathlib import Path

base = runpy.run_path(str(Path(__file__).with_name("test-api.py")))
META = {
    "io.modelcontextprotocol/protocolVersion": "2026-07-28",
    "io.modelcontextprotocol/clientCapabilities": {},
}


def request(method, **params):
    return {"jsonrpc": "2.0", "id": 11, "method": method, "params": params}


def initialize(version):
    return request(
        "initialize",
        protocolVersion=version,
        clientInfo={"name": "test", "version": "1"},
        capabilities={},
    )


def exercise(c, config):
    with sqlite3.connect(config["VESSEL_DB_PATH"]) as db:
        immutable_counts = {
            table: db.execute("SELECT COUNT(*) FROM " + table).fetchone()[0]
            for table in ("code_indexes", "snapshots", "ingestion_jobs", "plan_files")
        }
    assert immutable_counts["code_indexes"] > 0 and immutable_counts["snapshots"] > 0
    assert immutable_counts["ingestion_jobs"] == immutable_counts["plan_files"] == 0
    c.call("/api/auth/session", 201, {})
    c.headers["Cookie"] = c.last["Set-Cookie"].split(";")[0]
    c.headers["X-CSRF-Token"] = c.call("/api/auth/csrf")["csrf"]
    route = "/api/credentials"

    def credential(mode, allow):
        scopes = ["mcp:read"] + (["mcp:code"] if mode == "code" else [])
        tools = {"allowlist": allow, "experimental": [], "allExperimental": False}
        row = c.call(
            route,
            201,
            {
                "kind": "mcp_credential",
                "label": "fixture",
                "scopes": scopes,
                "mode": mode,
                "toolConfig": tools,
            },
        )
        return row["secretOnce"], route + "/" + row["credential"]["id"]

    token, detail = credential("direct", [])

    def rpc(body):
        return c.call("/mcp", data=body, token=token)

    def call(name, **args):
        result = rpc(request("tools/call", name=name, arguments=args))
        assert "result" in result, result.get("error")
        return result["result"]["structuredContent"]

    def names():
        return [
            t["name"] for t in rpc(request("tools/list", _meta=META))["result"]["tools"]
        ]

    def stdio(frames):
        stream = subprocess.run(
            [sys.argv[2]],
            env=config | {"VESSEL_MCP_API_KEY": token},
            input="".join(json.dumps(f) + "\n" for f in frames),
            capture_output=True,
            text=True,
            timeout=18,
            check=True,
        )
        assert token not in stream.stdout + stream.stderr
        return [json.loads(line) for line in stream.stdout.splitlines()]

    def usage():
        return c.call("/api/usage")["usage"]["creditsUsed"]

    def disabled(reply):
        assert reply["result"]["isError"]
        body = reply["result"]["structuredContent"]
        assert (
            body["error"]["code"] == "tool_disabled"
            and body["nextSteps"]
            and body["credits"]["used"] == 0
        )

    def benchmark(name, expected="ok", **args):
        samples = []
        for _ in range(7):
            start = time.monotonic()
            result = call(name, **args)
            samples.append(round((time.monotonic() - start) * 1000, 1))
            assert result["status"] == expected, (
                name,
                result["status"],
                result.get("error"),
            )
        print(
            name,
            "ms sorted",
            sorted(samples),
            "structured bytes",
            len(json.dumps(result, separators=(",", ":")).encode()),
        )

    def schemas(examples):
        catalog = rpc(request("tools/list"))["result"]["tools"]
        records = []
        for tool in catalog:
            name = tool["name"]
            assert ("outputSchema" in tool) == (
                name not in ("query-docs", "resolve-library-id")
            )
            if name not in examples:
                continue
            args = examples[name]
            response = rpc(request("tools/call", name=name, arguments=args))["result"]
            assert not response.get("isError") and not response["content"][0][
                "text"
            ].startswith("{"), name
            records.append([tool, args, response["structuredContent"]])
        subprocess.run(
            [
                "bun",
                str(
                    Path(__file__).resolve().parents[1]
                    / "packages/mcp-sandbox/test-mcp-schema.ts"
                ),
            ],
            input=json.dumps(records),
            text=True,
            check=True,
        )

    init = [
        initialize("2025-06-18"),
        {"jsonrpc": "2.0", "method": "notifications/initialized"},
    ]
    assert rpc(initialize("2025-11-25"))["result"]["protocolVersion"] == "2025-11-25"
    assert (
        rpc(request("server/discover", _meta=META))["result"]["resultType"]
        == "complete"
    )
    assert rpc(request("ping", _meta=META))["error"]["code"] == -32601
    assert rpc(request("ping"))["result"] == {}
    assert len(names()) == 7
    assert (
        call(
            "get-upgrade-guide",
            libraryId="/vercel/next.js",
            fromVersion="14.0.0",
            toVersion="15.0.0",
        )["upgrades"]["guide"]["changeEvents"][0]["summary"]
        == "cache changed"
    )
    assert (
        "15.0.0: cache changed"
        in call("plan-upgrade", libraryId="/vercel/next.js", fromVersion="14.0.0")[
            "upgrades"
        ]["preview"]["findings"]
    )
    assert (
        call("plan-upgrade", libraryId="/vercel/next.js", fromVersion="14.0.0")[
            "upgrades"
        ]["preview"]["applyAvailable"]
        is False
    )
    assert (
        call(
            "get-upgrade-guide",
            libraryId="/vercel/next.js",
            fromVersion="14.0.0",
            page=0,
        )["credits"]["used"]
        == 0
    )
    c.call(
        "/mcp",
        403,
        request("tools/call", name="execute", arguments={"code": "return 1"}),
        token=token,
    )
    assert call(
        "resolve-composition",
        manifests=[
            {
                "path": "package.json",
                "ecosystem": "npm",
                "content": '{"dependencies":{"react":"18.3.1"}}',
            }
        ],
    )["composition"]["edges"]
    disabled(rpc(request("tools/call", name="grep-code", arguments={})))
    assert call("search", query=33)["error"]["code"] == "invalid_arguments"
    assert call("search", query="routes", allExperimental=True)["credits"]["used"] == 0
    assert (
        call("resolve-library-id", libraryName="React", question="hooks")["libraryId"]
        == "/facebook/react"
    )
    start = time.monotonic()
    docs = call(
        "query-docs", context7CompatibleLibraryID="/facebook/react", userQuery="cleanup"
    )
    print(
        "direct ms/bytes",
        round((time.monotonic() - start) * 1000),
        len(json.dumps(docs)),
    )
    assert docs["citations"] and docs["docs"]["snippets"]
    assert (
        call("get-dependents", libraryId="/facebook/react")["dependents"]["dependents"][
            0
        ]["relationKind"]
        == "peer"
    )
    assert call("resolve-composition", packages=["react"])["composition"]
    assert call("resolve-composition", workspace=config["VESSEL_ALLOWED_ROOTS"])[
        "composition"
    ]
    assert (
        call("resolve-composition", workspace="/outside")["error"]["code"]
        == "workspace_path_denied"
    )
    schemas(
        {
            "resolve-library-id": {"libraryName": "React", "question": "hooks"},
            "query-docs": {"libraryName": "React", "userQuery": "cleanup"},
            "search": {"query": "cleanup"},
            "get-dependents": {"libraryId": "react"},
            "resolve-composition": {"packages": ["react"]},
            "get-upgrade-guide": {
                "libraryId": "/vercel/next.js",
                "fromVersion": "14.0.0",
            },
            "plan-upgrade": {"libraryId": "/vercel/next.js", "fromVersion": "14.0.0"},
        }
    )
    benchmark("search", expected="not_found", query="orchidchronicle")
    assert call(
        "search",
        query="cleanup",
        include=["docs"],
        workspace=config["VESSEL_ALLOWED_ROOTS"],
    )["docs"]["snippets"]
    assert call(
        "plan-upgrade",
        libraryId="/vercel/next.js",
        fromVersion="14.0.0",
        workspace=config["VESSEL_ALLOWED_ROOTS"],
    )["composition"]
    for suffix in ["@18.3.1", "/18.3.1"]:
        assert (
            call("query-docs", libraryId="/facebook/react" + suffix, query="cleanup")[
                "docs"
            ]["servedVersion"]
            == "18.3.1"
        )
    assert (
        call("query-docs", libraryId="react@17", version="18.3.1", query="cleanup")[
            "warnings"
        ][0]["code"]
        == "version_conflict"
    )
    assert (
        call("query-docs", libraryId="react", version="99.0.0", query="cleanup")[
            "status"
        ]
        == "version_not_found"
    )
    assert (
        call("get-upgrade-guide", libraryId="/vercel/next.js", fromVersion="99")[
            "status"
        ]
        == "version_not_found"
    )
    assert call("resolve-library-id", libraryName="reac", query="hooks")["candidates"]
    assert (
        "searchable"
        in call("resolve-library-id", libraryName="/vercel/swr", query="hooks")[
            "sourceNotice"
        ]
    )
    with sqlite3.connect(config["VESSEL_DB_PATH"]) as db:
        db.execute("UPDATE change_events SET evidence=?", ("e" * 265000,))
    guide = call("get-upgrade-guide", libraryId="/vercel/next.js", fromVersion="14.0.0")
    assert guide["upgrades"]["guide"]["changeEvents"][0]["evidence"] == "e" * 8192
    assert guide["paging"]["truncated"] and guide["paging"]["nextCursor"] is None
    assert any("truncated" in w["message"] for w in guide["warnings"])
    assert (
        call(
            "get-upgrade-guide",
            libraryId="/vercel/next.js",
            fromVersion="14.0.0",
            page=2,
        )["credits"]["used"]
        == 0
    )
    with sqlite3.connect(config["VESSEL_DB_PATH"]) as db:
        for number in range(1, 12):
            db.execute(
                """INSERT INTO change_events(visibility,scope_key,library_id,from_version,to_version,
                change_kind,summary,evidence,citation) SELECT visibility,scope_key,id,'14.0.0','15.0.0',
                'behavior',?,?,? FROM libraries WHERE canonical_id='/vercel/next.js'""",
                (f"change {number}", f"evidence {number}", f"notes/{number}.md"),
            )
    first = call(
        "get-upgrade-guide", libraryId="/vercel/next.js", fromVersion="14.0.0", page=1
    )
    second = call(
        "get-upgrade-guide", libraryId="/vercel/next.js", fromVersion="14.0.0", page=2
    )
    assert (
        first["paging"]["nextCursor"] == "2" and second["paging"]["nextCursor"] is None
    )
    evidence = (
        first["upgrades"]["guide"]["changeEvents"]
        + second["upgrades"]["guide"]["changeEvents"]
    )
    assert len(first["upgrades"]["guide"]["changeEvents"]) == 10 and len(evidence) == 12
    assert len({entry["citation"] for entry in evidence}) == 12
    tools = {
        "allowlist": ["diff-code"],
        "experimental": ["source-code"],
        "allExperimental": False,
    }
    c.call(
        detail + "/config",
        data={"mode": "direct", "scopes": ["mcp:read"], "toolConfig": tools},
        method="PUT",
    )
    assert len(names()) == 7 and "search" not in names()
    repo = "/vercel/swr"
    assert (
        call("grep-code", repo=repo, pattern="return [0-9]")["code"]["entries"][0][
            "line"
        ]
        == 2
    )
    assert (
        call("grep-code", repo=repo, pattern="return", glob="!**/*.ts")["code"][
            "entries"
        ]
        == []
    )
    assert (
        call("glob-code", repo=repo, sha="aaaaaaa", commit="bbbbbbb")["error"]["code"]
        == "invalid_arguments"
    )
    page = call("read-code", repo=repo, file_path="src/a.ts", limit=1)
    assert page["citations"][0]["commit"] == page["code"]["commit"]
    offset = int(page["paging"]["nextCursor"])
    assert (
        call("read-code", repo=repo, file_path="src/a.ts", offset=offset)["code"][
            "entries"
        ][0]["line"]
        == 2
    )
    assert (
        call("glob-code", repo=repo, pattern="**/*.ts")["code"]["entries"][0]["path"]
        == "src/a.ts"
    )
    assert (
        call("read-code", repo=repo, file_path="src/a.ts#L2-L2")["code"]["entries"][0][
            "text"
        ].strip()
        == "return 2"
    )
    assert call("read-code", repo=repo, file_path="src/a.ts", limit=1)["paging"][
        "truncated"
    ]
    assert (
        call("find-symbol", repo=repo, operation="outline")["code"]["entries"][0][
            "symbol"
        ]
        == "useSWR"
    )
    assert (
        call("diff-code", repo=repo, base="2.0.0", view="name-status")["code"][
            "entries"
        ][0]["change"]
        == "modified"
    )
    assert (
        call("read-code", repo=repo, file_path="missing")["error"]["code"]
        == "source_not_searchable"
    )
    before = usage()
    for lib, v, status in [
        (repo, "1.0.0", "preparing"),
        (repo, "9", "version_not_found"),
        ("/facebook/react", "18.3.1", "source_not_indexed"),
    ]:
        result = rpc(
            request(
                "tools/call", name="glob-code", arguments={"repo": lib, "version": v}
            )
        )["result"]
        body = result["structuredContent"]
        assert (
            not result.get("isError")
            and body["status"] == status
            and body["nextSteps"]
            and body["credits"]["used"] == 0
        )
        assert body["availableVersions"] and (
            status != "preparing" or body["retryAfterSeconds"] > 0
        )
    assert usage() == before
    schemas(
        {
            "glob-code": {"libraryId": repo},
            "read-code": {"repo": repo, "file_path": "src/a.ts"},
            "grep-code": {"repo": repo, "pattern": "return"},
            "find-symbol": {"repo": repo, "operation": "outline"},
            "diff-code": {"repo": repo, "base": "2.0.0", "view": "patch"},
        }
    )
    assert (
        call("read-code", repo=repo, file_path="src/a.ts#L2C1-L3C2", offset=2)["code"][
            "entries"
        ][0]["line"]
        == 2
    )
    assert (
        call("read-code", repo=repo, file_path="src/a.ts:2-3", offset=4)["error"][
            "code"
        ]
        == "invalid_arguments"
    )
    assert (
        call("read-code", repo=repo, file_path="src/a.ts", offset=2)["citations"][0][
            "id"
        ]
        != page["citations"][0]["id"]
    )
    assert call("glob-code", repo=repo, version="1111111")["code"]["version"] == "2.0.0"
    assert any(
        x.get("reason") == "binary"
        for x in call("glob-code", repo=repo, sha="1111111")["code"]["entries"]
    )
    assert (
        call("grep-code", repo=repo, pattern="return", type="ts", output_mode="count")[
            "code"
        ]["entries"][0]["count"]
        == 1
    )
    assert (
        call("grep-code", repo=repo, pattern="return missing")["warnings"][-1]["code"]
        == "word_fallback"
    )
    assert (
        call("grep-code", repo=repo, pattern="return", output_mode="bad")["error"][
            "code"
        ]
        == "invalid_arguments"
    )
    patch = call("diff-code", repo=repo, base="2.0.0", view="patch")
    assert [x["commit"][0] for x in patch["citations"]] == ["1", "2"]
    assert (
        call("diff-code", repo=repo, base="2.0.0", view="patch", symbol="missing")[
            "code"
        ]["entries"]
        == []
    )
    assert (
        call("diff-code", repo=repo, base="2.0.0", view="name-status", grep="missing")[
            "code"
        ]["entries"]
        == []
    )
    assert (
        call("diff-code", repo=repo, base="2.0.0", view="stat", scope="bad")["error"][
            "code"
        ]
        == "invalid_arguments"
    )
    sample = "fixture/lines"
    assert (
        call("glob-code", repo=sample, version="aaaaaaa")["error"]["code"]
        == "invalid_arguments"
    )
    assert (
        call("glob-code", repo=sample, revision="aaaaaaa1")["code"]["version"]
        == "1.0.0"
    )
    assert (
        call("glob-code", repo="https://github.com/fixture/lines/tree/2.0.0")["code"][
            "version"
        ]
        == "2.0.0"
    )
    assert (
        call("glob-code", repo=sample + "/tree/2.0.0", version="1.0.0")["error"]["code"]
        == "invalid_arguments"
    )
    lines = call("diff-code", repo=sample, base="1.0.0", view="patch")
    assert len(lines["code"]["entries"]) == 2
    assert {e["text"].strip() for e in lines["code"]["entries"]} == {
        "// inserted",
        "export const removed = 1",
    }
    assert any(
        c["path"] == "src/removed.ts" and c["version"] == "1.0.0"
        for c in lines["citations"]
    )
    refs = call("find-symbol", repo=sample, operation="references", symbol="read")
    assert refs["warnings"][-1]["code"] == "ambiguous_symbol"
    target = next(
        x["target"] for x in refs["code"]["entries"] if x["path"] == "src/lines.ts"
    )
    use = call(
        "find-symbol",
        repo=sample,
        operation="references",
        symbol="read",
        target=target,
        scope="src",
    )["code"]["entries"]
    assert (
        len(use) == 1
        and use[0]["enclosingSymbol"] == "caller"
        and use[0]["confidence"] == "location_only"
    )
    assert (
        call("grep-code", repo=sample, pattern="return", path="src", **{"-o": True})[
            "code"
        ]["entries"][0]["text"]
        == "return"
    )
    assert (
        len(
            call("grep-code", repo=sample, pattern="return 1", path="src", **{"-C": 1})[
                "code"
            ]["entries"]
        )
        == 3
    )
    assert (
        call(
            "find-symbol",
            repo=sample,
            operation="definition",
            symbol="read",
            at="src/lines.ts#L2",
        )["code"]["entries"][0]["line"]
        == 2
    )
    assert (
        call("find-symbol", repo=repo, operation="references", symbol="useSWR")["code"][
            "entries"
        ]
        == []
    )
    assert (
        call(
            "grep-code", repo=repo, pattern="return", output_mode="files_with_matches"
        )["code"]["entries"][0]["path"]
        == "src/a.ts"
    )
    assert (
        call("grep-code", repo=repo, pattern="src/a.ts#L2-L2")["code"]["entries"][0][
            "text"
        ].strip()
        == "return 2"
    )
    assert (
        call("diff-code", repo=sample, base="1.0.0", scope="repo", view="stat")["code"][
            "entries"
        ][-1]["path"]
        == "tests/lines.ts"
    )
    assert (
        call("diff-code", repo=sample, base="1.0.0", scope="package", view="stat")[
            "code"
        ]["entries"][0]["added"]
        == 1
    )
    frames = init + [
        request("ping"),
        request("tools/list"),
        request(
            "tools/call",
            name="query-docs",
            arguments={"libraryID": "react", "question": "cleanup"},
        ),
        request(
            "tools/call",
            name="read-code",
            arguments={"repo": repo, "file_path": "src/a.ts:2-3", "offset": 2},
        ),
        request(
            "tools/call", name="glob-code", arguments={"repo": repo, "version": "9"}
        ),
        request("tools/call", name="search", arguments={"query": "test"}),
    ]
    replies = stdio(frames)
    disabled(replies.pop())
    assert replies.pop()["result"]["structuredContent"]["status"] == "version_not_found"
    assert (
        replies.pop()["result"]["structuredContent"]["code"]["entries"][0]["line"] == 2
    )
    out = [reply["result"] for reply in replies]
    assert (
        len(out) == 4
        and out[0]["protocolVersion"] == "2025-06-18"
        and len(out[2]["tools"]) == 7
    )
    assert "Source:" in out[3]["content"][0]["text"]
    c.call(detail, method="DELETE")
    c.call("/mcp", 401, request("tools/list"), token=token)
    token, _ = credential("code", ["get-dependents", "search", "resolve-composition"])
    assert names() == ["docs", "search", "execute"]
    assert len(call("docs")["methods"]) == 5 and "workspace" not in json.dumps(
        call("docs")["methods"]
    )
    assert call("search", query="grep")["methods"] == []
    start = time.monotonic()
    result = call(
        "execute",
        code='async () => {console.log("ok");return (await vessel.getDependents({libraryId:"/facebook/react"})).dependents}',
    )
    print(
        "execute ms/bytes",
        round((time.monotonic() - start) * 1000),
        len(json.dumps(result)),
    )
    assert result["status"] == "ok", result.get("error")
    assert result["result"]["dependents"][0]["relationKind"] == "peer"
    # Partial indexed answers and empty searches retain the existing zero method-cost policy.
    assert result["credits"]["used"] == 1 and result["logs"] == ["ok"]
    arrow = 'async () => {const x=await vessel.search({query:"orchidchronicle"});return {schema:x.schemaId,count:x.docs.snippets.length};}'
    benchmark("execute", code=arrow)
    for local in (False, True):
        before = usage()
        codes = [
            "async () => 42",
            "async () => {}",
            arrow,
            "return 42",
            "async () => vessel.grepCode({})",
            "async () => vessel.queryDocs({query:42})",
            'async () => {await vessel.search({query:"a"}); throw Error()}',
        ]
        frames = [
            request("tools/call", name="execute", arguments={"code": code})
            for code in codes
        ]
        replies = stdio(init + frames)[1:] if local else [rpc(f) for f in frames]
        answers = [r["result"]["structuredContent"] for r in replies]
        assert [a["result"] for a in answers[:3]] == [
            42,
            None,
            {"schema": "vessel.answer/v1", "count": 0},
        ], [(a.get("result"), a.get("error")) for a in answers[:3]]
        assert [a["credits"]["used"] for a in answers] == [1, 1, 1, 0, 0, 0, 0]
        assert [x["method"] for x in answers[2]["credits"]["breakdown"]] == [
            "execute",
            "vessel.search",
        ]
        disabled(replies[4])
        assert all(r["result"]["isError"] for r in replies[3:])
        assert usage() == before + 3
    before = usage()
    for code in [
        "async () => {throw Error()}",
        'async () => "x".repeat(65536)',
        "async () => {while(true){}}",
        "async () => new Uint8Array(70000000).length",
        'async () => "x".repeat(65490)',
        'async () => {for(let i=0;i<65;i++) vessel.resolveLibraryId({libraryName:"react",query:"x"})}',
    ]:
        assert call("execute", code=code)["credits"]["used"] == 0
    assert usage() == before
    for method in ["search", "resolveComposition"]:
        denied = call(
            "execute", code="async () => vessel." + method + '({workspace:"/fixture"})'
        )
        assert (
            denied["error"]["code"] == "workspace_path_denied"
            and denied["credits"]["used"] == 0
        )
    assert usage() == before
    assert (
        Path(config["VESSEL_ALLOWED_ROOTS"], "package.json").read_text()
        == '{"dependencies":{"react":"18.3.1"}}'
    )
    with sqlite3.connect(config["VESSEL_DB_PATH"]) as db:
        for table, count in immutable_counts.items():
            assert db.execute("SELECT COUNT(*) FROM " + table).fetchone()[0] == count
        db.execute("UPDATE credentials SET expires_at='2000-01-01T00:00:00Z'")
    c.call("/mcp", 401, request("tools/list"), token=token)
    print(c.count, "loopback requests and", len(out) + 3 + 8, "stdio replies passed")


def run(root):
    c = base["Client"](base["free_port"]())
    config = {
        "PATH": os.environ["PATH"],
        "HOME": root,
        "VESSEL_DEPLOYMENT_PROFILE": "local",
        "VESSEL_DB_PATH": root + "/fixture.db",
        "VESSEL_API_ADDR": "127.0.0.1",
        "VESSEL_API_PORT": str(c.port),
        "VESSEL_PUBLIC_ORIGIN": c.origin,
        "VESSEL_ALLOWED_ROOTS": root,
        "VESSEL_MCP_BUN": shutil.which("bun"),
        "VESSEL_MCP_SANDBOX": str(
            Path(__file__).resolve().parents[1] / "packages/mcp-sandbox/runner.ts"
        ),
    }
    Path(root, "package.json").write_text('{"dependencies":{"react":"18.3.1"}}')
    subprocess.run(
        [sys.argv[3]],
        env=config | {"VESSEL_TEST_MCP_FIXTURE": config["VESSEL_DB_PATH"]},
        check=True,
    )
    with sqlite3.connect(config["VESSEL_DB_PATH"]) as db:
        db.execute("""INSERT INTO change_events(visibility,scope_key,library_id,from_version,to_version,
                   change_kind,breaking,summary,evidence,citation,created_at)
                   SELECT visibility,scope_key,id,'14.0.0','15.0.0','behavior',1,'cache changed',
                   'cache note','docs/caching.md',created_at FROM libraries WHERE canonical_id='/vercel/next.js'""")
        db.execute("""INSERT INTO library_versions(visibility,scope_key,library_id,raw_version,
                   normalized_version,is_latest,is_prerelease,created_at)
                   SELECT visibility,scope_key,id,'1.0.0','1.0.0',0,0,created_at FROM libraries
                   WHERE canonical_id='/vercel/swr'""")
    with open(root + "/log", "wb") as log:
        server = subprocess.Popen(
            [sys.argv[1]], cwd=root, env=config, stdout=log, stderr=log
        )
        try:
            subprocess.run(
                [
                    "curl",
                    "--noproxy",
                    "*",
                    "-fs",
                    "--retry",
                    "8",
                    "--retry-delay",
                    "1",
                    "--retry-connrefused",
                    c.origin + "/api/healthz",
                ],
                stdout=subprocess.DEVNULL,
                check=True,
            )
            exercise(c, config)
        finally:
            server.terminate()
            server.wait(timeout=12)
    assert "vsm_" not in Path(root, "log").read_text()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        run(directory)
