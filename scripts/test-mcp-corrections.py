"""Release regressions for #49; API, stdio, seed binaries, then contract-record path."""

import json
import runpy
import subprocess
import sys
import tempfile
from pathlib import Path

suite = runpy.run_path(str(Path(__file__).with_name("test-mcp.py")))
request, initialize = suite["request"], suite["initialize"]
records, failures = [], []
checks = 0


def check(label, passed):
    global checks
    checks += 1
    if not passed:
        failures.append(label)
        print("FAIL:", label)


def exercise(c, config):
    c.call("/api/auth/session", 201, {})
    c.headers["Cookie"] = c.last["Set-Cookie"].split(";")[0]
    c.headers["X-CSRF-Token"] = c.call("/api/auth/csrf")["csrf"]
    route = "/api/credentials"
    init = [
        initialize("2025-06-18"),
        {"jsonrpc": "2.0", "method": "notifications/initialized"},
    ]
    allow = [
        "search",
        "get-dependents",
        "get-upgrade-guide",
        "plan-upgrade",
        "diff-code",
    ]
    for mode in ("direct", "code"):
        scopes = ["mcp:read"] + (["mcp:code"] if mode == "code" else [])
        made = c.call(
            route,
            201,
            {
                "kind": "mcp_credential",
                "label": "corrections",
                "mode": mode,
                "scopes": scopes,
                "toolConfig": {
                    "allowlist": allow,
                    "experimental": ["source-code"],
                    "allExperimental": False,
                },
            },
        )
        token, detail = made["secretOnce"], route + "/" + made["credential"]["id"]

        def rpc(frame, local=False, token=token):
            if not local:
                return c.call("/mcp", data=frame, token=token)
            stream = subprocess.run(
                [sys.argv[2]],
                env=config | {"VESSEL_MCP_API_KEY": token},
                input="".join(json.dumps(f) + "\n" for f in init + [frame]),
                capture_output=True,
                text=True,
                timeout=18,
                check=True,
            )
            check(
                "stdio does not disclose fixture credential",
                token not in stream.stdout + stream.stderr,
            )
            return json.loads(stream.stdout.splitlines()[-1])

        catalog = {t["name"]: t for t in rpc(request("tools/list"))["result"]["tools"]}
        if mode == "code":
            methods = rpc(request("tools/call", name="docs"))["result"][
                "structuredContent"
            ]["methods"]
            catalog = {m["method"]: m for m in methods}

        def usage():
            return c.call("/api/usage")["usage"]["creditsUsed"]

        for local in (False, True):
            transport = mode + ("/stdio" if local else "/http")

            def verify(label, passed, transport=transport):
                check(transport + ": " + label, passed)

            def call(name, _mode=mode, _local=local, _catalog=catalog, **args):
                if _mode == "direct":
                    result = rpc(
                        request("tools/call", name=name, arguments=args), _local
                    )["result"]
                    body = result["structuredContent"]
                    records.append([_catalog[name], args, body])
                    verify(
                        "error bit matches status",
                        bool(result.get("isError")) == (body["status"] == "error"),
                    )
                    return body, result["content"][0]["text"]
                methods = {
                    "grep-code": "grepCode",
                    "get-dependents": "getDependents",
                    "read-code": "readCode",
                    "diff-code": "diffCode",
                    "find-symbol": "findSymbol",
                    "glob-code": "globCode",
                    "query-docs": "queryDocs",
                    "get-upgrade-guide": "getUpgradeGuide",
                    "plan-upgrade": "planUpgrade",
                    "resolve-library-id": "resolveLibraryId",
                }
                code = (
                    "async () => vessel."
                    + methods.get(name, name)
                    + "("
                    + json.dumps(args)
                    + ")"
                )
                envelope = rpc(
                    request("tools/call", name="execute", arguments={"code": code}),
                    _local,
                )["result"]["structuredContent"]
                if envelope["status"] != "ok":
                    return envelope, ""
                body = envelope["result"]
                method = _catalog["vessel." + methods.get(name, name)]
                records.append(
                    [
                        {
                            "name": name,
                            "inputSchema": method["inputSchema"],
                            "outputSchema": method["outputSchema"],
                        },
                        args,
                        body,
                    ]
                )
                verify(
                    "guest credit fields",
                    body.get("credits", {}).get("remaining", "absent") is None,
                )
                verify(
                    "batch units match method",
                    envelope["credits"]["used"] == 1 + body["credits"]["used"],
                )
                return body, ""

            for module in ("search", "source"):
                tests = runpy.run_path(
                    str(Path(__file__).with_name("test-mcp-" + module + ".py"))
                )
                tests["exercise"](call, verify, mode, catalog)
            if mode == "code":
                before = usage()
                failed = rpc(
                    request(
                        "tools/call",
                        name="execute",
                        arguments={
                            "code": 'async () => {await vessel.search({query:"cleanup"});await vessel.queryDocs({query:42});}'
                        },
                    ),
                    local,
                )["result"]
                verify(
                    "failed second method discards batch units",
                    failed["isError"]
                    and failed["structuredContent"]["credits"]["used"] == 0
                    and usage() == before,
                )
                discovery = rpc(request("tools/call", name="docs"), local)["result"][
                    "structuredContent"
                ]
                search = next(
                    m for m in discovery["methods"] if m["method"] == "vessel.search"
                )
                verify(
                    "guest discovery include parity",
                    search["inputSchema"]["properties"]["include"].get("default")
                    == ["docs"],
                )
        c.call(detail, method="DELETE")
    print(
        "Correction checks:",
        checks,
        "failed:",
        len(failures),
        "HTTP requests:",
        c.count,
    )


if __name__ == "__main__":
    original_port = suite["base"]["free_port"]

    def free_port():
        while True:
            port = original_port()
            if not 39180 <= port <= 39500:
                return port

    suite["base"]["free_port"] = free_port
    suite["run"].__globals__["exercise"] = exercise
    with tempfile.TemporaryDirectory() as directory:
        suite["run"](directory)
    Path(sys.argv[4]).write_text(json.dumps(records))
    if failures:
        raise SystemExit(1)
