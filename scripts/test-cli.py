"""python3 scripts/test-cli.py /absolute/vessel /absolute/vessel-api"""

import json
import os
import runpy
import shutil
import socket
import sqlite3
import subprocess
import sys
import tempfile
from contextlib import closing
from pathlib import Path

import cli_paths
import cli_regressions as regression

ROOT = Path(__file__).resolve().parents[1]
BINARY, API = (Path(x).resolve() for x in sys.argv[1:])
COUNT = 0


def cli(*args, code=0, data="", **options):
    global COUNT
    env = ENV | options
    result = subprocess.run(
        [BINARY, *args, "--json"],
        cwd=DIR,
        env=env,
        input=data,
        text=True,
        capture_output=True,
        check=False,
        timeout=30,
    )
    for name in ("VESSEL_API_TOKEN", "VESSEL_MCP_API_KEY"):
        if name in env:
            assert env[name] not in result.stdout + result.stderr
    body = json.loads(result.stdout)
    assert result.returncode == code, (
        args[:3],
        bool(options.get("VESSEL_API_URL")),
        result.returncode,
        code,
        body.get("error"),
    )
    assert body["schemaVersion"] == "1"
    COUNT += 1
    return body


def seed():
    with closing(sqlite3.connect(DIR / "vessel.db")) as db:
        db.executescript("""
        INSERT INTO libraries(visibility,scope_key,canonical_id,ecosystem,package_name) VALUES
          ('public','public','/npm/widget','npm','widget'),('public','public','/npm/a','npm','a'),('public','public','/npm/b','npm','b');
        INSERT INTO libraries(tenant_id,visibility,scope_key,canonical_id,ecosystem,package_name) VALUES ('other','private','t:other','/npm/hidden','npm','hidden');
        INSERT INTO package_relations(visibility,scope_key,source_library_id,target_library_id,target_package,target_ecosystem,relation_kind,specifier,resolved_version,citation)
          SELECT 'public','public',id,1,'widget','npm','dependency','^1','1.0.0','package.json' FROM libraries WHERE id>1;
        INSERT INTO library_versions(visibility,scope_key,library_id,raw_version,normalized_version) VALUES
          ('public','public',1,'1.0.0','1.0.0'),('public','public',1,'2.0.0','2.0.0'),('public','public',2,'1','1');
        INSERT INTO snapshots(visibility,scope_key,library_id,version_id,source_set_key,completeness) VALUES ('public','public',1,1,'fixture','complete');
        INSERT INTO active_snapshots(visibility,scope_key,library_id,version_id,snapshot_id) VALUES ('public','public',1,1,1);
        INSERT INTO change_events(visibility,scope_key,library_id,from_version,to_version,change_kind,summary,evidence,citation)
          VALUES ('public','public',1,'1.0.0','2.0.0','breaking','New widget API','New widget API','notes.md');
        INSERT INTO libraries(visibility,scope_key,canonical_id,ecosystem,package_name) VALUES ('public','public','/pypi/lib','pypi','lib');
        INSERT INTO library_versions(visibility,scope_key,library_id,raw_version,normalized_version) VALUES ('public','public',5,'1.0.0','1.0.0'),('public','public',3,'1.0.0','1.0.0');
        INSERT INTO snapshots(visibility,scope_key,library_id,version_id,source_set_key,completeness) VALUES ('public','public',3,5,'fixture','partial');
        INSERT INTO active_snapshots(visibility,scope_key,library_id,version_id,snapshot_id) VALUES ('public','public',3,5,2);
        INSERT INTO library_versions(visibility,scope_key,library_id,raw_version,normalized_version) VALUES ('public','public',5,'2.0.0','2.0.0'),('public','public',3,'2.0.0','2.0.0');
        INSERT INTO snapshots(visibility,scope_key,library_id,version_id,source_set_key,completeness) VALUES
          ('public','public',1,2,'fixture','complete'),('public','public',5,4,'fixture','complete'),
          ('public','public',5,6,'fixture','complete'),('public','public',3,7,'fixture','partial');
        INSERT INTO active_snapshots(visibility,scope_key,library_id,version_id,snapshot_id) VALUES
          ('public','public',1,2,3),('public','public',5,4,4),('public','public',5,6,5),('public','public',3,7,6);
        INSERT INTO change_events(visibility,scope_key,library_id,from_version,to_version,change_kind,summary,evidence,citation)
          VALUES ('public','public',5,'1','2','breaking','Python library','Python library','changes.md');
        INSERT INTO ingestion_jobs(tenant_id,visibility,scope_key,coalescing_key,kind,control_state,state,attempt_budget) VALUES
          ('local','private','local','one','ingest','active','queued',2),('local','private','local','two','ingest','active','failed',2);
        """)


def composition():
    cmd = ("composition", "resolve")
    package = DIR / "package.json"
    text = '{"dependencies":{"widget":"^1"}}'
    package.write_text(text)
    lock = DIR / "package-lock.json"
    lock.write_text('{"packages":{"node_modules/widget":{"version":"1.0.0"}}}')
    files = ("--manifest", package, "--lockfile", lock)
    for options in (files, files[2:], ("--workspace", DIR)):
        expected = cli(*cmd, *options, VESSEL_ALLOWED_ROOTS=str(DIR))["composition"]
        row = expected["resolved"][0]
        assert row["documentationSnapshot"] == "snapshot:1" and row["lockfileResolved"]
        actual = cli(*cmd, *options, VESSEL_ALLOWED_ROOTS=f"{DIR}/")["composition"]
        assert actual == expected
    assert cli(*cmd, "--stdin", data=text)["composition"]["edges"]
    for args, data, error in [
        ((), "", "invalid_manifest"),
        (("--stdin",), "bad", "invalid_manifest"),
        (("--stdin",), "x" * 262145, "payload_too_large"),
        (("--manifest", package) * 65, "", "payload_too_large"),
        (("--manifest", "Cargo.toml"), "", "unsupported_ecosystem"),
    ]:
        assert cli(*cmd, *args, data=data, code=2)["error"]["code"] == error
    assert (
        cli(
            *cmd,
            "--workspace",
            DIR,
            code=4,
            VESSEL_ALLOWED_ROOTS=str(DIR),
            VESSEL_DEPLOYMENT_PROFILE="hosted",
            VESSEL_PUBLIC_ORIGIN="https://example.org",
        )["error"]["code"]
        == "workspace_path_denied"
    )
    cli(*cmd, *files, code=4, VESSEL_ALLOWED_ROOTS=str(DIR / "nested"))
    assert package.read_text() == text
    package.write_text(" " * 210000 + "{}")
    assert cli(*cmd, *(files[:2] * 2), code=2)["error"]["code"] == "payload_too_large"
    lock.write_text("bad")
    cli(*cmd, *files, code=2)


def parity():
    while True:
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        if not 39180 <= port <= 39500:
            break
    client = runpy.run_path(str(ROOT / "scripts/test-api.py"))["Client"](port)
    env = ENV | {
        "VESSEL_API_PORT": str(port),
        "VESSEL_PUBLIC_ORIGIN": client.origin,
        "VESSEL_DEPLOYMENT_PROFILE": "local",
    }
    proc = subprocess.Popen(
        [API], cwd=DIR, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL
    )
    try:
        subprocess.run(
            [
                "curl",
                "-qfs",
                "--retry",
                "8",
                "--retry-connrefused",
                client.origin + "/api/healthz",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        client.call("/api/auth/session", 201, {})
        client.headers["Cookie"] = client.last["Set-Cookie"].split(";")[0]
        client.headers["X-CSRF-Token"] = client.call("/api/auth/csrf")["csrf"]
        token = client.call(
            "/api/credentials", 201, {"kind": "api_token", "label": "cli"}
        )["secretOnce"]
        remote = {"VESSEL_API_URL": client.origin, "VESSEL_API_TOKEN": token}
        args = (
            "library",
            "dependents",
            "/npm/widget",
            "--limit",
            "1",
            "--version",
            "1.0.0",
        )
        first = args
        for name in ("a", "b"):
            local = cli(*args)
            other = cli(*args, **remote)
            for body in (local, other):
                body.pop("requestId")
            assert local == other
            assert local["dependents"]["dependents"][0]["libraryId"] == "/npm/" + name
            cursor = local["paging"]["nextCursor"]
            if name == "a":
                assert cursor
                args += ("--cursor", cursor)
        assert cursor is None
        cli("queue", "pause", *regression.REASON, code=4, **remote)
        regression.parity(cli, remote)
        for env in ({}, remote):
            cli(*first, "--cursor", "72313a30", code=2, **env)
        assert (
            cli("upgrade", "plan", "/npm/widget", "--from", "1.0.0", **remote)[
                "upgrades"
            ]["preview"]["applyAvailable"]
            is False
        )
        with closing(sqlite3.connect(DIR / "vessel.db")) as db:
            db.execute("DROP TABLE package_relations")
        for page in (first, args):
            for env in ({}, remote):
                err = cli(*page, code=6, **env)
                assert err["error"]["code"] == "temporarily_unavailable"
    finally:
        proc.terminate()
        proc.wait(timeout=12)


def run():
    cli("help")
    cli("unknown", code=2)
    cli("doctor", code=6)
    cli("doctor", code=2, VESSEL_DB_BACKEND="invalid")
    cli("init")
    assert cli("migrate")["applied"] == 0
    assert cli("doctor")["migrations"]
    seed()
    cli("library", "dependents", "bad", code=2)
    cli("library", "dependents", "/npm/missing", code=3)
    cli("library", "dependents", "/npm/widget", "--cursor", "bad", code=2)
    for name in ("apply", "verify", "rollback", "execute", "codemod"):
        cli("upgrade", name, code=2)
    for sub in ("guide", "plan"):
        cli("upgrade", sub, "/npm/widget", code=2)
        cli("upgrade", sub, "/npm/widget", "--from", "0", code=3)
        result = cli("upgrade", sub, "/npm/widget", "--from", "1.0.0", "--to", "2.0.0")
        if sub == "guide":
            assert (
                result["upgrades"]["guide"]["changeEvents"][0]["summary"]
                == "New widget API"
            )
        else:
            assert result["upgrades"]["guide"] is None
            assert "New widget API" in str(result["upgrades"]["preview"]["findings"])
    assert result["upgrades"]["preview"]["applyAvailable"] is False
    assert (
        cli("upgrade", "plan", "/npm/a", "--from", "1", code=3)["error"]["code"]
        == "source_not_indexed"
    )
    cli("upgrade", "plan", "/npm/widget", "--from", "1.0.0", "--apply", code=2)
    composition()
    cli_paths.provenance(cli, DIR)
    regression.controls(cli, DIR)
    regression.health(cli)
    parity()
    result = cli("library", "dependents", "/npm/widget", code=6)
    assert result["error"]["code"] == "temporarily_unavailable"
    print(COUNT, "CLI calls passed including HTTP parity")


with tempfile.TemporaryDirectory() as root:
    DIR = Path(root)
    ENV = {"PATH": os.environ["PATH"], "HOME": root, "VESSEL_INSTALL_DIR": root}
    shutil.copy(ROOT / "apps/cli/vessel-remote.py", DIR)
    run()
