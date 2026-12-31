"""Run with python3 scripts/test-api.py /absolute/path/to/vessel-api.

Uses a disposable SQLite DB, or an isolated Postgres database when VESSEL_TEST_PG_URL is set.
Never log query strings, request/response bodies or credential values on failure.
"""

import json
import os
import sqlite3
import tempfile
from pathlib import Path

from api_catalog import catalog, jobs
from api_client import Client, oauth, rpc
from api_p2_evidence import release_notes, workspace_locks
from api_process import free_port, serve
from api_runtime import configure, expiry, hosted, lifecycle
from api_validation import validated


def exercise(c, redirect):
    call = c.call
    assert call("/api/readyz")["writable"]
    assert call("/.well-known/oauth-authorization-server")[
        "client_id_metadata_document_supported"
    ]
    assert (
        call("/.well-known/oauth-protected-resource/mcp")["resource"]
        == c.origin + "/mcp"
    )
    call("/api/healthz", 405, {})
    assert "GET" in c.last["Allow"]
    for name in ("apply", "verify", "rollback"):
        call("/api/upgrade/" + name, 404, {})
    session = "/api/auth/session"
    call(session, 403, {}, Origin="https://example.org")
    call(session, 400, {"returnTo": "//example.org"})
    call(session, 201, {})
    cookie = c.last["Set-Cookie"]
    assert "HttpOnly" in cookie and "SameSite=Lax" in cookie and "Path=/" in cookie
    c.headers["Cookie"] = cookie.split(";")[0]
    call(session, 401, Cookie=c.headers["Cookie"] + "x")
    assert call(session)["session"]["csrfRequired"]
    call(session, 403, method="DELETE")
    c.headers["X-CSRF-Token"] = call("/api/auth/csrf")["csrf"]
    route = "/api/credentials"
    for invalid in ("2099-01-01 00:00:00", "bad", False, 123):
        call(
            route, 400, {"kind": "api_token", "label": "invalid", "expiresAt": invalid}
        )
    for kind in ("api_token", "mcp_credential"):
        result = call(route, 201, {"kind": kind, "label": "client"})
        secret = result["secretOnce"]
        detail = route + "/" + result["credential"]["id"]
        assert secret not in json.dumps(call(route)) and secret not in json.dumps(
            call(detail)
        )
        call(
            detail + "/config",
            data={"toolConfig": {"allowlist": ["search"]}},
            method="PUT",
        )
        call(detail + "/config")
        call(detail + "/config", data={"mode": "direct"}, method="PUT")
        if kind == "mcp_credential":
            pack = ["grep-code", "glob-code", "read-code", "find-symbol"]
            for selection, wanted in [
                ("source-code", pack),
                ("code-tools", pack),
                ("diff-code", pack + ["diff-code"]),
                ("read-code", ["read-code"]),
            ]:
                config = call(
                    detail + "/config",
                    data={"toolConfig": {"experimental": [selection]}},
                    method="PUT",
                )
                assert [
                    t for t in config["effectiveTools"] if t in pack + ["diff-code"]
                ] == wanted
            call(
                "/api/admin/settings",
                data={"allowedExperimentalTools": ["read-code", "diff-code"]},
                method="PUT",
            )
            config = call(
                detail + "/config",
                data={"toolConfig": {"allExperimental": True}},
                method="PUT",
            )
            assert [
                t for t in config["effectiveTools"] if t in pack + ["diff-code"]
            ] == ["read-code"]
            call(
                "/api/admin/settings",
                data={"allowedExperimentalTools": None},
                method="PUT",
            )
        if kind == "api_token":
            call("/api/usage", token=secret)
            call("/api/admin/audit", 403, token=secret)
            rpc(c, secret, 401)
        else:
            rpc(c, secret)
            rpc(c, secret, 403, "code")
            call("/mcp?access_token=forbidden", 401, {}, token=secret)
        call(detail, method="DELETE")
        rpc(c, secret, 401)
        call("/api/usage", 401, token=secret)
    registration = {
        "client_name": "Native",
        "redirect_uris": [redirect],
        "token_endpoint_auth_method": "none",
    }
    call(
        "/oauth/register",
        400,
        registration
        | {
            "grant_types": [
                "authorization_code",
                "urn:ietf:params:oauth:grant-type:device_code",
            ]
        },
    )
    if os.getenv("VESSEL_TEST_VSCODE_CIMD") == "1":
        oauth(
            c,
            "https://vscode.dev/oauth/client-metadata.json",
            "http://127.0.0.1:33418/",
            deny_only=True,
        )
    client = call("/oauth/register", 201, registration)["client_id"]
    oauth(c, client, redirect)
    oauth(c, "configured", redirect)
    call("/api/search?q=test")
    missing = call("/api/composition/resolve", data={"requested": ["react@18.0.0"]})
    assert missing["status"] == "not_found" and missing["warnings"]
    composition = "/api/composition/resolve"
    call(composition, 403, {"workspace": c.workspace + "-sibling"})
    call(composition, 403, {"workspace": c.workspace + "/linked"})
    call(composition, data={"workspace": c.workspace})
    manifest = {"path": "package.json", "ecosystem": "npm", "content": "{}"}
    call(composition, 413, {"manifests": [manifest] * 65})
    call(composition, 413, {"manifests": [manifest | {"content": "x" * 262145}]})
    call("/api/upgrade/plan-preview", 404, {"targetLibrary": "react"})
    catalog(c)
    release_notes(c)
    workspace_locks(c)
    call("/api/libraries/missing", 400)
    call("/api/catalog/example/missing", 404)
    call("/api/jobs", 403, {"kind": "index"}, **{"X-CSRF-Token": "wrong"})
    job = jobs(c)
    assert call("/api/jobs/" + job["id"])["id"] == job["id"]
    for action in ["pause", "drain", "resume"]:
        call("/api/admin/jobs/" + action, data={"reason": "maintenance"})
    for path in ["audit", "diagnostics", "settings", "sources", "jobs"]:
        call("/api/admin/" + path)
    src = "/api/admin/sources"
    saved = call(src, 201, {"kind": "registry", "rawLocator": "npm/react"})
    item = src + "/" + saved["id"]
    call(item, data={"crawlProfile": "quick"}, method="PUT")
    assert call(item)["crawlProfile"] == "quick"
    assert call(item + "/test", data={})["details"]["fetched"] is False
    for action in ("disable", "enable"):
        call(item + "/" + action, data={})
        assert call(item)["enabled"] == (action == "enable")
    call("/api/admin/jobs/cancel", data={"ids": [job["id"]], "reason": "cleanup"})
    assert call("/api/jobs/" + job["id"])["status"] == "cancelled"
    lifecycle(c)
    settings = "/api/admin/settings"
    call(settings, data={"apiKeysEnabled": False}, method="PUT")
    assert not call(settings)["apiKeysEnabled"]
    call(route, 403, {"kind": "api_token", "label": "disabled"})
    assert len(call("/api/admin/audit")["audit"]) >= 8
    previous = c.headers["Cookie"]
    call(session, 201, {})
    c.headers["Cookie"] = c.last["Set-Cookie"].split(";")[0]
    call(session, 401, Cookie=previous)
    call(session, 403, method="DELETE")
    c.headers["X-CSRF-Token"] = call("/api/auth/csrf")["csrf"]
    call(session, method="DELETE")
    call(session, 401)


def run(root):
    c = Client(free_port())
    redirect = "http://127.0.0.1:8599/callback"
    config = {
        "PATH": os.environ["PATH"],
        "HOME": root,
        "VESSEL_DEPLOYMENT_PROFILE": "local",
        "VESSEL_API_ADDR": "127.0.0.1",
        "VESSEL_API_PORT": str(c.port),
        "VESSEL_PUBLIC_ORIGIN": c.origin,
        "VESSEL_DB_PATH": root + "/fixture.db",
        "VESSEL_PRE_REGISTERED_CLIENTS": json.dumps(
            [
                {
                    "client_id": "configured",
                    "client_name": "Configured",
                    "redirect_uris": [redirect],
                }
            ]
        ),
    }
    c.db = config["VESSEL_DB_PATH"]
    c.workspace = root + "/workspace"
    Path(c.workspace).mkdir()
    Path(c.workspace, "linked").symlink_to(root)
    Path(c.workspace, "package.json").write_text('{"dependencies":{"react":"18.0.0"}}')
    config["VESSEL_ALLOWED_ROOTS"] = c.workspace
    pg = os.getenv("VESSEL_TEST_PG_URL")
    if pg:
        config.update(
            VESSEL_DB_BACKEND="postgres",
            VESSEL_PG_URL=os.environ["VESSEL_TEST_PG_APP_URL"],
            VESSEL_PG_MIGRATE_URL=pg,
            VESSEL_PG_APP_ROLE=os.environ["VESSEL_TEST_PG_APP_ROLE"],
        )
    with open(root + "/log", "wb") as log:
        configure(c, config, root, log)
        with serve(c, config, root, log):
            exercise(c, redirect)
            expiry(c)
            if not pg:
                with sqlite3.connect(config["VESSEL_DB_PATH"]) as db:
                    assert (
                        "vsm_"
                        not in db.execute(
                            "SELECT secret_hash FROM credentials LIMIT 1"
                        ).fetchone()[0]
                    )
                    assert not db.execute(
                        "SELECT 1 FROM oauth_cimd_cache WHERE client_id = 'https://vscode.dev/oauth/client-metadata.json'"
                    ).fetchone()
                    db.execute("DROP TABLE usage_ledger")
                assert not c.call("/api/readyz", 503)["ok"]
        hosted(c)
    logs = Path(root, "log").read_text()
    assert all(
        x not in logs
        for x in ("vses_", "vsm_", "vsl_", "access_token=", "code_verifier")
    )
    print("Schema checks:", validated)
    print(
        "Postgres" if pg else "SQLite",
        c.count,
        "HTTP assertions passed; clean shutdown",
    )


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as directory:
        run(directory)
