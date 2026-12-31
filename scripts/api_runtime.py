"""Additional real socket, worker, failure and persistence checks for scripts/test-api.py."""

import os
import secrets
import socket
import subprocess
import sys
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from time import monotonic
from urllib.parse import urlencode

from api_catalog import sql


def free_port():
    while True:
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
            if not 39180 <= port <= 39500:
                return port


@contextmanager
def serve(c, config, root, log):
    start = monotonic()
    server = subprocess.Popen([Path(sys.argv[1]).resolve()], cwd=root, env=config, stdout=log, stderr=log)
    try:
        while True:
            try:
                c.call("/api/healthz")
                break
            except ConnectionRefusedError:
                assert server.poll() is None and monotonic() - start < 15, "API startup failed"
        c.startup = (monotonic() - start) * 1000
        c.pid = server.pid
        yield
    finally:
        server.terminate()
        server.wait(timeout=12)
    assert server.returncode == 0


def worker(c):
    tick = os.getenv("VESSEL_TEST_WORKER")
    assert tick, "set VESSEL_TEST_WORKER to the vessel_worker.fixture.main binary"
    env = {"PATH": os.environ["PATH"], "VESSEL_API_FIXTURE_DB": c.db}
    for key in ("VESSEL_TEST_PG_APP_URL", "VESSEL_TEST_PG_APP_ROLE"):
        if key in os.environ:
            env[key] = os.environ[key]
    run = subprocess.run([tick], env=env, cwd=c.workspace, check=False, capture_output=True, timeout=15)
    assert run.returncode == 0, "worker tick failed"


def worker_retry(c):
    remote = {
        "kind": "ingest",
        "sourceKind": "registry",
        "locator": "npm/demo",
        "version": "2.10.0",
        "metadata": {"title": "never index"},
    }
    catalog = "/api/catalog/npm/demo"
    before = c.call(catalog)["docs"]
    remote_id = c.call("/api/jobs", 201, remote)["id"]
    worker(c)
    failed = c.call("/api/jobs/" + remote_id)
    assert (
        failed["status"] == "failed" and failed["attempts"] == 1 and "source_adapter_required" in failed["error"]
    )
    assert c.call(catalog)["docs"] == before
    marker = "offline" + secrets.token_hex(8)
    site = remote | {
        "sourceKind": "docs_site",
        "locator": f"http://127.0.0.1:{free_port()}/docs",
        "libraryId": "/npm/demo",
        "metadata": {"label": marker},
    }
    snapshots = "SELECT COUNT(*) FROM active_snapshots"
    count = sql(c, snapshots, scalar=True)
    for descriptor in (
        None,
        "{",
        '{"label":"' + marker + '"}',
        '{"metadata":{}, "sourceId":0, "schemaVersion":1}',
    ):
        job_id = int(c.call("/api/jobs", 201, site)["id"])
        if descriptor is not None:
            sql(c, f"UPDATE ingestion_jobs SET payload_json='{descriptor}' WHERE id={job_id};")
        worker(c)
        row = c.call(f"/api/jobs/{job_id}")
        expected = (
            "source_adapter_required"
            if descriptor is None or "schemaVersion" in descriptor
            else "invalid_source_job"
        )
        assert row["status"] == "failed" and row["attempts"] == 1 and expected in row["error"]
        assert sql(c, snapshots, scalar=True) == count
        assert sql(c, f"SELECT COUNT(*) FROM documents WHERE content LIKE '%{marker}%'", scalar=True) == "0"
        assert not c.call("/api/search?q=" + marker)["docs"]["snippets"]
        assert c.call(catalog)["docs"] == before
    directory = Path(c.workspace, "docs")
    directory.mkdir()
    body = {"kind": "ingest", "sourceKind": "local_dir", "locator": str(directory), "version": "1.1.0"}
    c.call("/api/jobs", 400, body | {"locator": str(directory.parent.parent)})
    c.call("/api/jobs", 403, body | {"locator": str(directory.parent / "linked")})
    source = c.call("/api/admin/sources", 201, {"kind": "local_dir", "rawLocator": str(directory)})
    body["sourceId"] = source["id"]
    job = c.call("/api/jobs", 201, body)
    worker(c)
    assert c.call("/api/jobs/" + job["id"])["status"] == "failed"
    for n in range(4):
        (directory / f"fixture-{n}.md").write_text(f"# Catalog {n}\n\nOrchard tree sample {n}.\n")
    retry = c.call("/api/admin/jobs/retry", data={"id": job["id"]})
    assert retry["id"] != job["id"]
    worker(c)
    assert c.call("/api/jobs/" + retry["id"])["status"] == "done"
    blocked = c.call("/api/jobs", 201, body | {"version": "1.1.1"})
    source_path = "/api/admin/sources/" + source["id"]
    c.call(source_path + "/disable", data={})
    worker(c)
    assert "invalid_source_job" in c.call("/api/jobs/" + blocked["id"])["error"]
    c.call(source_path + "/enable", data={})
    next_job = c.call("/api/jobs", 201, body | {"version": "1.2.0"})
    worker(c)
    assert c.call("/api/jobs/" + next_job["id"])["status"] == "done"


def faults(c):
    settings = "/api/admin/settings"
    original = c.call(settings)
    sql(c, "ALTER TABLE audit_events RENAME TO fixture_audit;")
    try:
        c.call(settings, 500, {"experimentalEnabled": False}, method="PUT")
        c.call("/api/admin/jobs/pause", 500, {})
        c.call(c.credential + "/config", 500, {"scopes": ["api:read"]}, method="PUT")
        assert c.call(settings) == original
        assert c.call(c.credential)["scopes"] == c.initial_scopes
    finally:
        sql(c, "ALTER TABLE fixture_audit RENAME TO audit_events;")
    deps = "/api/catalog/npm/demo/dependents"
    for limit in ("0", "201", "bad"):
        assert c.call(deps + "?limit=" + limit, 400)["error"]["code"] == "invalid_request"
    assert c.call(deps + "?cursor=bad", 400)["error"]["code"] == "invalid_cursor"
    sql(c, "ALTER TABLE package_relations RENAME TO fixture_missing;")
    try:
        assert c.call(deps, 500)["error"]["code"] == "internal"
    finally:
        sql(c, "ALTER TABLE fixture_missing RENAME TO package_relations;")
    for table in ["active_snapshots", "snapshot_documents"]:
        sql(c, f"ALTER TABLE {table} RENAME TO fixture_missing;")
        try:
            c.call("/api/catalog/npm/demo?version=2.10.0", 500)
        finally:
            sql(c, f"ALTER TABLE fixture_missing RENAME TO {table};")


def replica_checks(c):
    config = c.config
    second = type(c)(free_port())
    second.headers = c.headers | {"Host": f"127.0.0.1:{c.port}"}
    search = "/api/search?q=orchard&limit=1&version=1.1.0"
    first = c.call(search)
    token = first["paging"]["nextCursor"]
    assert token and first["version"] == "1.1.0"
    settings = "/api/admin/settings"
    c.call(settings, data={"dcrEnabled": False}, method="PUT")
    with serve(second, config | {"VESSEL_API_PORT": str(second.port)}, c.root, c.log):
        second.call("/api/auth/session")
        assert "registration_endpoint" not in second.call("/.well-known/oauth-authorization-server")
        second.call("/oauth/register", 403, {})
        page = second.call(search + "&" + urlencode({"cursor": token}))
        assert page["citations"][0]["id"] != first["citations"][0]["id"]
        second.call("/api/search?q=orchard&version=1.2.0&cursor=" + token, 400)
        second.call("/api/search?q=other&cursor=" + token, 400)
        assert second.call(c.credential)["createdAt"] == c.created
        assert second.call(c.credential + "/config")["updatedAt"] == c.updated
    c.count += second.count
    c.call(settings, data={"dcrEnabled": True}, method="PUT")
    assert "registration_endpoint" in c.call("/.well-known/oauth-authorization-server")
    for field in ("oauthEnabled", "registrationEnabled"):
        c.call(settings, data={field: False}, method="PUT")
        assert "registration_endpoint" not in c.call("/.well-known/oauth-authorization-server")
        c.call("/oauth/register", 403, {})
        c.call(settings, data={field: True}, method="PUT")
    c.call(c.credential, method="DELETE")
    assert c.call(c.credential)["revokedAt"]


def lifecycle(c):
    created = c.call(
        "/api/credentials", 201, {"kind": "api_token", "label": "timestamp", "scopes": ["api:read", "api:write"]}
    )["credential"]
    c.credential = "/api/credentials/" + created["id"]
    c.initial_scopes = created["scopes"]
    c.created = created["createdAt"]
    assert datetime.fromisoformat(c.created).tzinfo
    for path in ("/api/admin/settings", c.credential + "/config"):
        for body in ({}, {"unknown": True}, {"mode": False}):
            c.call(path, 400, body, method="PUT")
    sql(c, "UPDATE credentials SET created_at='2020-02-03 04:05:06' WHERE label='timestamp';")
    c.created = "2020-02-03T04:05:06Z"
    assert c.call(c.credential)["createdAt"] == c.created
    assert c.call(c.credential + "/config")["updatedAt"] == c.created
    faults(c)
    worker_retry(c)
    c.updated = c.call(c.credential + "/config", data={"scopes": ["api:read"]}, method="PUT")["updatedAt"]
    assert datetime.fromisoformat(c.updated) > datetime.fromisoformat(c.created)
    assert c.call(c.credential + "/config")["scopes"] == ["api:read"]
    replica_checks(c)
    if os.getenv("VESSEL_BENCH"):
        samples = []
        for _ in range(30):
            c.call("/api/search?q=orchard&limit=2")
            samples.append(c.elapsed)
        kb = int(Path(f"/proc/{c.pid}/status").read_text().split("VmRSS:")[1].split()[0])
        print(
            f"API only: startup {c.startup:.1f} ms, idle {kb} KiB, search HTTP p95 {sorted(samples)[28]:.1f} ms (30 samples)"
        )


def expiry(c):
    c.call("/api/auth/session", 201, {})
    c.headers["Cookie"] = c.last["Set-Cookie"].split(";")[0]
    sql(c, "UPDATE sessions SET expires_at = 1 WHERE revoked_at IS NULL;")
    c.call("/api/auth/session", 401)


def hosted(c):
    origin = "https://vessel.example"
    c.headers = {"Origin": origin}
    with serve(
        c, c.config | {"VESSEL_DEPLOYMENT_PROFILE": "hosted", "VESSEL_PUBLIC_ORIGIN": origin}, c.root, c.log
    ):
        c.call("/api/auth/session", 403, {}, Origin=origin)
        c.call("/api/auth/session", 401)


def configure(c, config, root, log):
    config.update(VESSEL_CURSOR_KEY=secrets.token_hex(32), VESSEL_API_REPLICAS="2", VESSEL_QUEUE_CAPACITY="2")
    c.config = config
    c.root = root
    c.log = log
