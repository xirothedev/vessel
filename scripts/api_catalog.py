"""Live OpenAPI assertions and scoped SQL fixtures for the API integration suite."""

import json
import os
import re
import sqlite3
import subprocess
from pathlib import Path
from urllib.parse import urlencode

from jsonschema import Draft202012Validator

SPEC = json.loads((Path(__file__).parents[1] / "packages/contracts/openapi.json").read_text())


validated = {"requests": 0, "responses": 0}


def validate(path, verb, body, payload, status):
    if status >= 300:
        return
    route = path.split("?")[0]
    route = next((key for key in SPEC["paths"] if re.fullmatch(re.sub(r"\{[^}]+\}", "[^/]+", key), route)), None)
    assert route, "undocumented route"
    op = SPEC["paths"][route][verb.lower()]
    response = op["responses"][str(status)]
    for part, data in [(op.get("requestBody"), body), (response, payload)]:
        if not part or "content" not in part:
            continue
        validated["responses" if part is response else "requests"] += 1
        schema = next(iter(part["content"].values()))["schema"]
        validator = Draft202012Validator({"components": SPEC["components"], **schema})
        issue = next(validator.iter_errors(data), None)
        if issue:
            raise AssertionError(f"{verb} {route} {issue.json_path}: {issue.validator}")


def sql(c, statements, *, scalar=False):
    if os.getenv("VESSEL_TEST_PG_URL"):
        from urllib.parse import urlsplit

        db = urlsplit(os.environ["VESSEL_TEST_PG_URL"])
        env = {
            "PATH": os.environ["PATH"],
            "PGDATABASE": db.path[1:],
            "PGUSER": db.username,
            "PGHOST": db.hostname,
            "PGPORT": str(db.port),
            "PGPASSWORD": db.password,
        }
        result = subprocess.run(
            ["psql", "-XqAt", "-v", "ON_ERROR_STOP=1"],
            env=env,
            input=statements,
            check=False,
            capture_output=True,
            text=True,
        )
        assert not result.returncode, "fixture SQL failed"
        return result.stdout.strip() if scalar else None
    else:
        with sqlite3.connect(c.db) as db:
            if scalar:
                return str(db.execute(statements).fetchone()[0])
            db.executescript(statements)


def seed(c):
    stmts = []

    def add(table, cols, values):
        stmts.append(
            f"INSERT INTO {table}(tenant_id,visibility,scope_key,{cols}) VALUES ('local','private','local',{values});"
        )

    for ident, name in [(501, "demo"), (502, "peer")]:
        add("libraries", "id,canonical_id,ecosystem,package_name", f"{ident},'/npm/{name}','npm','{name}'")
    add("libraries", "id,canonical_id,ecosystem,package_name", "503,'pypi:/org/example','pypi','example'")
    for ident, version in enumerate(["2.10.0", "2.9.0", "3.0.0-rc.1", "1.0.0", "4.0.0", "5.0.0", "1.0.1"], 501):
        lib = {506: 502, 507: 503}.get(ident, 501)
        add(
            "library_versions",
            "id,library_id,raw_version,normalized_version,is_prerelease",
            f"{ident},{lib},'{version}','{version}',{int('-' in version)}",
        )
        if ident == 505:
            continue
        add(
            "snapshots",
            "id,library_id,version_id,source_set_key,schema_version,extractor_version,chunker_version,completeness,document_count,chunk_count",
            f"{ident},{lib},{ident},'fixture',1,1,1,'complete',3,0",
        )
        add("active_snapshots", "library_id,version_id,snapshot_id", f"{lib},{ident},{ident}")
        for ordinal in range(3):
            doc = ident * 10 + ordinal
            text = "á" * 750 if not ordinal else "fixture text"
            add(
                "documents",
                "id,doc_key,url_or_path,content_hash,content,extractor_version",
                f"{doc},'d{doc}','doc{doc}.md','h{doc}','{text}',1",
            )
            add("snapshot_documents", "snapshot_id,document_id,ordinal", f"{ident},{doc},{ordinal}")
    for n in range(1, 14):
        add(
            "change_events",
            "library_id,to_version,change_kind,breaking,summary,evidence,citation",
            f"501,'2.0.{n}','feature',{int(n == 1)},'change {n}','{'not breaking' if n == 2 else 'release note'}','cite-{n}'",
        )
    for version in ["1.0.0", "3.0.0"]:
        add(
            "change_events",
            "library_id,to_version,change_kind,breaking,summary,evidence,citation",
            f"501,'{version}','fix',0,'outside','outside','outside'",
        )
    add(
        "release_entries",
        "library_id,version_id,title,body,source_url,extractor_version",
        "501,501,'Release','Published notes','release.md',1",
    )
    add(
        "package_relations",
        "source_library_id,source_version_id,target_package,target_ecosystem,relation_kind,specifier,citation,provenance",
        "501,501,'peer','npm','dependency','^5.0.0','edge.md','manifest'",
    )
    add(
        "compatibility_constraints",
        "library_id,version_range,target_package,target_ecosystem,target_range,constraint_kind,citation,provenance",
        "501,'^2.0.0','peer','npm','>=5.0.0','peer','peer.md','manifest'",
    )
    add(
        "composition_recipes",
        "id,recipe_key,recipe_version,title,libraries_json",
        "501,'recipe',1,'Read the migration notes','[\"/npm/demo@^2.0.0\"]'",
    )
    add("composition_recipe_steps", "recipe_id,ordinal,title,body,citation", "501,1,'Read','Check API','guide.md'")
    sql(c, "\n".join(stmts))


def catalog(c):
    call = c.call
    seed(c)
    other = call("/api/upgrade/plan-preview", data={"libraryId": "pypi:/org/example", "toVersion": "1.0.1"})
    assert other["upgrades"]["preview"]["targetEcosystem"] == "pypi"
    lib = "/api/catalog/npm/demo"
    first = call(lib + "?limit=1")
    assert first["version"] == "2.10.0" and first["paging"]["truncated"]
    assert len(first["docs"]["snippets"][0]["body"].encode()) == 1200
    cursor = first["paging"]["nextCursor"]
    last = call(lib + "?cursor=" + cursor)
    assert len(last["docs"]["snippets"]) == 2 and not last["paging"]["truncated"]
    call(lib + "?version=1.0.0&cursor=" + cursor, 400)
    assert call(lib + "?version=v2.9.0")["version"] == "2.9.0"
    assert call(lib + "?version=4.0.0")["status"] == "preparing"
    assert call(lib + "?version=3.0.0-rc.1")["version"] == "3.0.0-rc.1"
    call(lib + "?version=2.11.0", 404)
    guide = "/api/upgrade/guide?" + urlencode({"libraryId": "/npm/demo", "fromVersion": "1.0.0"})
    first = call(guide)["upgrades"]["guide"]
    assert call(guide + "&page=1")["upgrades"]["guide"] == first
    second = call(guide + "&page=2")["upgrades"]["guide"]
    assert len(first["changeEvents"]) == 10 and len(second["changeEvents"]) == 4
    assert [e["breaking"] for e in first["changeEvents"][:3]] == ["yes", "no", "unknown"]
    assert second["changeEvents"][0]["citation"] == "cite-11" and "release.md" in second["citations"]
    assert "outside" not in str([first, second])
    for page in ("0", "-1", "3", "18446744073709551615", "18446744073709551616"):
        call(guide + "&page=" + page, 400)
    call(guide + "&toVersion=8.0.0", 404)
    call(guide + "&toVersion=1.0.0", 400)
    comp = call("/api/composition/resolve", data={"requested": ["demo@2.10.0", "peer@5.0.0"]})["composition"]
    assert len(comp["documentationSnapshots"]) == 2 and comp["edges"][0]["toPackage"] == "peer"
    assert (
        comp["constraints"][0]["evaluation"] == "satisfied"
        and comp["recipes"][0]["steps"][0]["citation"] == "guide.md"
    )
    preview = call(
        "/api/upgrade/plan-preview",
        data={
            "libraryId": "/npm/demo",
            "fromVersion": "1.0.0",
            "citations": ["false citation"],
            "findings": ["false assertion"],
        },
    )
    assert "false citation" not in str(preview) and "false assertion" not in str(preview)
    plan = preview["upgrades"]["preview"]
    assert not plan["applyAvailable"] and "guide.md" in plan["citations"] and "change 1" in str(plan["findings"])
    assert len(call("/api/usage")["usage"]["tools"]) >= 3


def jobs(c):
    call = c.call
    path = "/api/jobs"
    call(path, 400, {"kind": "index", "sourceKind": "npm", "locator": "react"})
    src = call("/api/admin/sources", 201, {"kind": "registry", "rawLocator": "npm/demo", "libraryId": "/npm/demo"})
    body = {"kind": "ingest", "sourceId": src["id"], "version": "2.10.0"}
    call(path, 404, body | {"sourceId": "999999"})
    for changes in (
        {"sourceId": 1},
        {"version": 1},
        {"sourceKind": "git"},
        {"libraryId": "/npm/peer"},
        {"metadata": []},
        {"metadata": {"pages": 501}},
        {"crawlProfile": "other"},
    ):
        call(path, 400, body | changes)
    item = "/api/admin/sources/" + src["id"]
    call(item + "/disable", data={})
    call(path, 403, body)
    call(item + "/enable", data={})
    first = call(path, 201, body)
    assert call(path, 201, body)["id"] == first["id"]
    assert call(path, 201, body | {"version": "v2.10.0"})["coalesced"]
    second = call(path, 201, body | {"version": "2.9.0"})
    assert second["id"] != first["id"]
    assert call(path, 201, body)["coalesced"]
    assert call(path, 429, body | {"version": "2.8.0"})["error"]["code"] == "queue_full"
    for route in (path, "/api/admin/jobs"):
        page = call(route + "?limit=1")
        assert page["jobs"] == [call(path + "/" + second["id"])]
        cursor = page["paging"]["nextCursor"]
        assert call(route + "?cursor=" + cursor)["jobs"][0]["id"] == first["id"]
        call(route + "?limit=0", 400)
        call(route + "?status=done&cursor=" + cursor, 400)
    call("/api/admin/jobs/cancel", data={"ids": [second["id"]]})
    return first
