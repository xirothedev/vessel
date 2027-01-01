"""Release regressions. Called with the isolated CLI fixture from test-cli.py."""

import hashlib
import json
import sqlite3
from contextlib import closing
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread

REASON = ("--reason", "scheduled maintenance")
RESTORE = ("restore", "--confirm", "--quiesced", "--non-interactive", *REASON)


def controls(cli, root):
    def sql(statement):
        with closing(sqlite3.connect(root / "vessel.db")) as db, db:
            return db.execute(statement).fetchall()

    sql("""INSERT INTO ingestion_jobs(tenant_id,visibility,scope_key,coalescing_key,kind,control_state,state,attempt_budget) VALUES
        ('local','private','local','three','ingest','active','running',2),('local','private','local','four','ingest','active','partial',2)""")
    initial = sql("SELECT * FROM ingestion_jobs ORDER BY id")
    estimate = cli("queue", "estimate", "--profile", "quick", "--pages", "3")
    assert estimate["queued"] == estimate["running"] == 1
    assert estimate["estimate"] == {
        "source": None,
        "kind": "crawl",
        "profile": "quick",
        "pages": 3,
        "depth": 1,
        "pageCap": 10,
        "hardCap": 500,
        "estimatedCredits": 3,
    }
    cli("queue", "estimate", "--profile", "quick", "--pages", "11", code=2)
    source = cli("queue", "estimate", "--docs-site", "https://example.org/docs")[
        "estimate"
    ]["source"]
    assert source == {"kind": "docs_site", "locator": "https://example.org/docs"}
    cli("queue", "estimate", "--docs-site", "bad", code=2)
    cli("job", "list")
    cli("job", "retry", "--id", "1", *REASON, code=5)
    cli("job", "cancel", "--id", "1", code=2)
    cli("queue", "pause", code=2)
    for action, state in [("pause", "paused"), ("drain", "draining")]:
        cli("queue", action, *REASON)
        denied = cli("job", "retry", "--id", "2", *REASON, code=5)
        assert denied["error"]["code"] == "queue_" + state
        assert denied["error"]["retryAfterSeconds"] == 30
        assert "queue status" in denied["error"]["message"]
    assert sql("SELECT * FROM ingestion_jobs ORDER BY id") == initial
    assert sql("SELECT count(*) FROM audit_events") == [(2,)]
    cli("queue", "resume", *REASON)
    full = cli("job", "retry", "--id", "2", *REASON, code=6, VESSEL_QUEUE_CAPACITY="1")
    assert full["error"]["code"] == "queue_full"
    assert sql("SELECT * FROM ingestion_jobs ORDER BY id") == initial
    assert sql("SELECT count(*) FROM audit_events") == [(3,)]
    for job in (2, 4):
        row = cli("job", "retry", "--id", str(job), *REASON)
        assert row["retryOf"] == str(job) and int(row["id"]) > 4
        assert cli("job", "status", "--id", row["id"])["retryOf"] == str(job)
        assert sql(
            f"SELECT state,attempt,attempt_budget,retry_of FROM ingestion_jobs WHERE id={int(row['id'])}"
        ) == [("queued", 0, 2, job)]
    assert sql("SELECT * FROM ingestion_jobs WHERE id<=4 ORDER BY id") == initial
    for job, outcome in [
        (1, "cancelled"),
        (1, "noop"),
        (2, "noop"),
        (3, "cancel_requested"),
        (3, "noop"),
    ]:
        before = sql("SELECT count(*) FROM audit_events")
        result = cli("job", "cancel", "--id", str(job), *REASON)
        assert result["outcome"] == outcome
        assert result["cancelled"] == int(outcome == "cancelled")
        assert result["requested"] == int(outcome == "cancel_requested")
        if outcome == "noop":
            assert sql("SELECT count(*) FROM audit_events") == before
            continue
        actor, reason, scope, target, meta = sql(
            "SELECT actor,reason,scope_key,target_id,metadata_json FROM audit_events ORDER BY id DESC LIMIT 1"
        )[0]
        assert (actor, reason, scope, target) == (
            "local-owner",
            REASON[1],
            "local",
            str(job),
        )
        assert json.loads(meta)["state"] == (
            "cancelled" if outcome == "cancelled" else "running"
        )
    assert sql("SELECT state,control_state FROM ingestion_jobs WHERE id=3") == [
        ("running", "cancel_requested")
    ]
    assert sql("SELECT count(*) FROM audit_events") == [(7,)]
    assert cli("job", "status", "--id", "1")["state"] == "cancelled"
    status = cli("diagnostics", "status")
    assert status["jobCounts"]["queued"] == 2 and status["cancelRequested"] == 1
    assert status["sidecars"] == {"checked": False}
    bulk = ("job", "bulk-cancel", "--state")
    cli(*bulk, "queued", code=2)
    cli(*bulk, "all", *REASON, code=2)
    cli(*bulk, "running", "--library-id", "0", *REASON, code=2)
    assert cli(*bulk, "queued", "--library-id", "1", *REASON)["matched"] == 0
    repeated = cli(*bulk, "running", *REASON)
    assert repeated["matched"] == repeated["noop"] == 1 and repeated["requested"] == 0
    result = cli(*bulk, "queued", *REASON)
    assert result["matched"] == result["cancelled"] == 2 and result["noop"] == 0
    assert sql("SELECT count(*) FROM ingestion_jobs WHERE state='queued'") == [(0,)]
    assert cli(*bulk, "queued", *REASON)["cancelled"] == 0
    rows = sql(
        "SELECT actor,reason,metadata_json FROM audit_events WHERE action='bulk_cancel' ORDER BY id"
    )
    assert len(rows) == 1 and rows[0][:2] == ("local-owner", REASON[1])
    assert json.loads(rows[0][2])["queued_cancelled"] == 2
    cli("backup", "--file", "active.db")
    cli(*RESTORE, "--file", "active.db", code=5)
    sql("UPDATE ingestion_jobs SET state='cancelled' WHERE id=3")
    cli("backup")
    cli("backup", code=5)
    for action in ("pause", "drain", "resume", "pause"):
        cli("queue", action, *REASON)
    assert cli("runtime", "status")["queue"] == "paused"
    audit = cli("diagnostics", "audit")
    assert REASON[1] not in json.dumps(audit)
    assert audit["actions"] == [event["action"] for event in audit["events"]]
    assert "pause" in audit["actions"]
    assert sorted(
        (int(e["id"]), e["action"], e["targetKind"], e["createdAt"], e["reasonPresent"])
        for e in audit["events"]
    ) == sql(
        "SELECT id,action,target_kind,created_at,reason<>'' FROM audit_events ORDER BY id"
    )
    for flags in [
        [],
        ["--confirm"],
        ["--quiesced"],
        ["--confirm", "no", "--quiesced"],
        ["--confirm", "--confirm", "--quiesced"],
    ]:
        cli("restore", "--non-interactive", *flags, *REASON, code=2)
        assert cli("doctor")["queue"] == "paused"
    cli("restore", "--confirm", "--quiesced", code=2)
    backup = root / "vessel.db.backup"
    bad = root / "bad.db"
    bad.write_bytes(b"not a database")
    (root / "bad.db.sha256").write_text(hashlib.sha256(bad.read_bytes()).hexdigest())
    cli(*RESTORE, "--file", bad, code=5)
    assert cli("doctor")["queue"] == "paused"
    assert cli(*RESTORE)["applied"] == 0
    assert cli("diagnostics", "status")["queue"] == "running"
    with closing(sqlite3.connect(backup)) as db, db:
        db.execute("PRAGMA journal_mode=DELETE")
        db.execute("DROP TABLE tenant_settings")
        db.execute("DROP TABLE usage_ledger")
        db.execute("ALTER TABLE sources DROP COLUMN enabled")
        # Construct an isolated v10 archive, retaining its original immutability triggers.
        triggers = db.execute(
            "SELECT name,sql FROM sqlite_master WHERE type='trigger' AND tbl_name='schema_migrations'"
        ).fetchall()
        for name, _ in triggers:
            db.execute(f'DROP TRIGGER "{name}"')
        db.execute("DELETE FROM schema_migrations WHERE version=11")
        for _, ddl in triggers:
            db.execute(ddl)
    cli(*RESTORE, code=5)
    (root / "vessel.db.backup.sha256").write_text(
        hashlib.sha256(backup.read_bytes()).hexdigest()
    )
    assert cli(*RESTORE)["applied"] == 1
    assert cli("doctor")["version"] == 11


def parity(cli, remote):
    for env in ({}, remote):
        for option, invalid in [
            ("--limit", ["0", "201", "abc", "1.5"]),
            ("--cursor", ["bad", "deadbeef"]),
        ]:
            for val in invalid:
                cli("library", "dependents", "/npm/widget", option, val, code=2, **env)
        for val in ("0", "no", "9223372036854775808", "--id"):
            cli("job", "status", "--id", val, code=2, **env)
        cli("job", "list", "--id", "1", code=2, **env)
        cli("job", "cancel", "--id", "1", "--reason", " ", code=2, **env)
        for sub in ("guide", "plan"):
            answer = cli("upgrade", sub, "/npm/b", "--from", "1.0.0", **env)
            assert any("Partial" in w["message"] for w in answer["warnings"])
            assert any("No cited changes" in w["message"] for w in answer["warnings"])
            cli("upgrade", sub, "/npm/a", "--from", "1", code=3, **env)
    for target, eco, version, latest in [
        ("/npm/widget", "npm", "1.0.0", "2.0.0"),
        ("/pypi/lib", "pypi", "1.0.0", "2.0.0"),
    ]:
        cmd = ("upgrade", "plan", target, "--from", version)
        local = cli(*cmd)["upgrades"]["preview"]
        assert local == cli(*cmd, **remote)["upgrades"]["preview"]
        assert local["targetEcosystem"] == eco and local["toVersion"] == latest
        assert local["applyAvailable"] is False


def health(cli):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_POST(self):
            assert self.path == "/api/admin/jobs/pause"
            assert json.loads(self.rfile.read(int(self.headers["Content-Length"]))) == {
                "reason": REASON[1]
            }
            self.send_response(200)
            self.end_headers()
            self.wfile.write(json.dumps({"state": state}).encode())

        def do_GET(self):
            assert self.path == "/api/admin/diagnostics"
            self.send_response(200)
            self.end_headers()
            self.wfile.write(
                json.dumps(
                    {"diagnostics": {"ok": ok, "schema": {"migrated": current}}}
                ).encode()
            )

    while True:
        server = HTTPServer(("127.0.0.1", 0), Handler)
        if not 39180 <= server.server_port <= 39500:
            break
        server.server_close()
    with server:
        thread = Thread(target=server.serve_forever)
        thread.start()
        try:
            for ok, current in [(False, True), (True, False), (True, True)]:
                result = cli(
                    "doctor",
                    code=0 if ok and current else 6,
                    VESSEL_API_URL=f"http://127.0.0.1:{server.server_port}",
                    VESSEL_API_TOKEN="fixture-only",
                )
                assert result["ok"] == (ok and current)
                if not result["ok"]:
                    assert result["error"]["code"] == "preparing"
            remote = {
                "VESSEL_API_URL": f"http://127.0.0.1:{server.server_port}",
                "VESSEL_API_TOKEN": "fixture-only",
            }
            for state in ["running", "paused"]:
                result = cli(
                    "queue",
                    "pause",
                    *REASON,
                    code=5 if state == "running" else 0,
                    **remote,
                )
            assert result["warnings"][0]["code"] == "audit_reason_unconfirmed"
            for sub in ["retry", "cancel"]:
                cli("job", sub, "--id", "2", *REASON, code=6, **remote)
            cli("job", "bulk-cancel", "--state", "queued", *REASON, code=6, **remote)
        finally:
            server.shutdown()
            thread.join()
