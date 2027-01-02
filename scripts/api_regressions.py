"""Shared release API regressions against real, scoped Store records."""

import json
from pathlib import Path
from urllib.parse import urlencode

from api_catalog import sql


def evidence(c):
    call = c.call
    lib = "/api/catalog/npm/demo"
    alias = "/api/catalog/org/demo"
    sql(
        c,
        """
    INSERT INTO library_aliases(tenant_id,visibility,scope_key,alias,alias_kind,library_id,active,revision)
    VALUES ('local','private','local','/org/demo','legacy',501,1,1),('local','private','local','peer','legacy',501,1,1);
    INSERT INTO package_relations(tenant_id,visibility,scope_key,source_library_id,source_version_id,target_package,target_ecosystem,relation_kind,specifier,resolved_version,citation,provenance)
    VALUES ('local','private','local',501,501,'peer','npm','peer','^5','5.0.0','edge2.md','manifest'),
           ('local','private','local',501,502,'peer','npm','dev','^5','5.0.0','edge3.md','manifest');
    """,
    )
    chosen = call(alias + "@1.0.0?version=v2.9.0")
    assert chosen["libraryId"] == "/npm/demo" and "/org/demo" in chosen["aliases"]
    assert (
        chosen["suffixVersion"] == "1.0.0"
        and chosen["requestedVersion"] == "v2.9.0"
        and chosen["servedVersion"] == "2.9.0"
    )
    assert "version_override" in [w["code"] for w in chosen["warnings"]]
    options = call("/api/search?q=query&library=peer")
    assert options["status"] == "ambiguous" and set(options["candidates"]) == {
        "/npm/demo",
        "/npm/peer",
    }
    for path in [lib, alias + "/dependents", "/api/search?library=/org/demo&q=example"]:
        sep = "&" if "?" in path else "?"
        pending = call(path + sep + "version=4.0.0")
        assert (
            pending["status"] == "preparing"
            and pending["versionMatch"] == "none"
            and pending["servedVersion"] is None
        )
        assert pending["retryAfterSeconds"] and pending["nextSteps"]
        missing = call(path + sep + "version=99.0.0", 200 if sep == "&" else 404)
        detail = missing if sep == "&" else missing["error"]["details"]
        assert (
            detail["versionMatch"] == "none"
            and detail["servedVersion"] is None
            and "2.10.0" in detail["availableVersions"]
        )
    deps = "/api/catalog/npm/peer/dependents?limit=1"
    for token in ("0", "-1", "00", "bad"):
        assert call(deps + "&cursor=" + token, 400)["error"]["code"] == "invalid_cursor"
    first = call(deps + "&version=5.0.0")
    row = first["dependents"]["dependents"][0]
    assert row["version"] == "2.10.0" and row["resolvedVersion"] == "5.0.0"
    cursor = first["paging"]["nextCursor"]
    assert (
        cursor
        and call(deps + "&version=5.0.0&cursor=" + cursor)["dependents"]["dependents"][
            0
        ]["version"]
        == "2.9.0"
    )
    call(deps + "&cursor=" + cursor, 400)
    sql(c, "ALTER TABLE package_relations RENAME TO fixture_relations;")
    try:
        err = call(deps + "&version=5.0.0&cursor=" + cursor, 500)
        assert err["error"]["code"] == "internal"
    finally:
        sql(c, "ALTER TABLE fixture_relations RENAME TO package_relations;")
    sql(
        c,
        """
    INSERT INTO snapshots(tenant_id,visibility,scope_key,id,library_id,version_id,source_set_key,schema_version,extractor_version,chunker_version,completeness,reason,document_count,chunk_count)
    VALUES ('local','private','local',601,501,505,'partial',1,1,1,'partial','page limit',2,0);
    INSERT INTO snapshot_documents(tenant_id,visibility,scope_key,snapshot_id,document_id,ordinal)
    VALUES ('local','private','local',601,5010,0),('local','private','local',601,5011,1);
    INSERT INTO active_snapshots(tenant_id,visibility,scope_key,library_id,version_id,snapshot_id)
    VALUES ('local','private','local',501,505,601);
    """,
    )
    partial = call(lib + "?version=4.0.0&limit=1")
    for part in (
        partial,
        call(lib + "?version=4.0.0&cursor=" + partial["paging"]["nextCursor"]),
    ):
        assert part["status"] == "partial" and "page limit" in str(part["warnings"])
    answer = call("/api/composition/resolve", data={"requested": ["demo@4.0.0"]})
    assert answer["composition"]["verdict"] == "unknown" and "Partial" in str(
        answer["warnings"]
    )


def composition(c):
    endpoint = "/api/composition/resolve"

    def resolve(**data):
        return c.call(endpoint, data=data)["composition"]

    def manifest(root, spec="*", eco="npm"):
        return {
            "path": root + "/package.json",
            "ecosystem": eco,
            "content": json.dumps({"dependencies": {"demo": spec}}),
        }

    def lock(root, version, eco="npm"):
        return {
            "path": root + "/package-lock.json",
            "ecosystem": eco,
            "content": json.dumps({"dependencies": {"demo": {"version": version}}}),
        }

    for spec, expected in [("^2.0.0", None), ("2.10.0", "2.10.0")]:
        row = resolve(manifests=[manifest("a", spec)])["resolved"][0]
        assert (
            row["resolvedVersion"] == expected
            and not row["lockfileResolved"]
            and row["documentationSnapshot"]
        )
    for reverse in (False, True):
        locks = [lock("a", "1.0.0"), lock("b", "2.10.0")]
        manifests = [manifest("a"), manifest("b")]
        if reverse:
            locks.reverse()
            manifests.reverse()
        comp = resolve(manifests=manifests, lockfiles=locks)
        assert len(comp["documentationSnapshots"]) == 2
        edges = [
            (e["sourcePath"], e["lockPath"], e["resolvedVersion"])
            for e in comp["edges"]
            if e["toPackage"] == "demo"
        ]
        assert sorted(edges) == [
            ("a/package.json", "a/package-lock.json", "1.0.0"),
            ("b/package.json", "b/package-lock.json", "2.10.0"),
        ]
        peers = ["peer@4.0.0", "peer@5.0.0"]
        if reverse:
            peers.reverse()
        multi = resolve(requested=["demo@2.10.0", *peers])
        assert multi["verdict"] == "unknown" and all(
            r["evaluation"] == "unknown" for r in multi["constraints"]
        )
        assert "Multiple possible" in str(multi["warnings"])
    mixed = resolve(
        manifests=[manifest("a"), manifest("a", "*", "bun")],
        lockfiles=[lock("a", "1.0.0", "bun"), lock("a", "2.10.0")],
    )
    assert [(r["ecosystem"], r["resolvedVersion"]) for r in mixed["resolved"]] == [
        ("npm", "2.10.0"),
        ("bun", "1.0.0"),
    ]
    c.call(
        endpoint,
        409,
        {
            "manifests": [manifest("a")],
            "lockfiles": [lock("a", "1.0.0"), lock("a", "2.10.0")],
        },
    )
    absent = resolve(requested=["demo@99.0.0", "peer@5.0.0"])
    assert absent["verdict"] == "unknown" and absent["warnings"]
    assert absent["resolved"][0]["documentationSnapshot"] is None
    sql(
        c,
        """INSERT INTO compatibility_constraints(tenant_id,visibility,scope_key,library_id,version_range,target_package,target_ecosystem,target_range,constraint_kind,citation,provenance)
    VALUES ('local','private','local',501,'custom:unsupported','peer','npm','>=4.0.0','peer','unknown.md','manifest');""",
    )
    unknown = resolve(requested=["demo@2.10.0", "peer@5.0.0"])
    assert {r["evaluation"] for r in unknown["constraints"]} == {
        "satisfied",
        "unknown",
    } and unknown["verdict"] == "unknown"


def long_notes(c):
    tail = "x" * 4200 + " breaking change"
    huge = "x" * 8300 + " breaking change"
    short_unicode = "á" * 3000 + " breaking change"
    long_unicode = "á" * 4200 + " breaking change"
    sql(
        c,
        f"""INSERT INTO release_entries(tenant_id,visibility,scope_key,library_id,version_id,title,body,source_url,extractor_version)
    VALUES ('local','private','local',501,501,'Notes','No breaking changes','negative.md',1),
           ('local','private','local',501,501,'Notes','{tail}','late.md',1),
           ('local','private','local',501,501,'Notes','{huge}','huge.md',1),
           ('local','private','local',501,501,'Notes','{short_unicode}','unicode-short.md',1),
           ('local','private','local',501,501,'Notes','{long_unicode}','unicode-long.md',1);
    INSERT INTO composition_recipe_steps(tenant_id,visibility,scope_key,recipe_id,ordinal,title,body,citation)
    VALUES ('local','private','local',501,2,'Read','{huge}','long.md');""",
    )
    page = c.call(
        "/api/upgrade/guide?libraryId=/npm/demo&fromVersion=1.0.0&toVersion=2.10.0&page=2"
    )
    changes = {
        e["citation"]: e["breaking"] for e in page["upgrades"]["guide"]["changeEvents"]
    }
    assert (
        changes["negative.md"] == "no"
        and changes["late.md"] == "yes"
        and changes["huge.md"] == "unknown"
        and changes["unicode-short.md"] == "yes"
        and changes["unicode-long.md"] == "unknown"
    )
    assert "truncated" in str(page["warnings"]) and page["paging"]["truncated"]
    assert "unicode-short.md" not in str(page["warnings"])
    assert all(
        len(e["evidence"].encode()) <= 8192 and len(e["summary"].encode()) <= 8192
        for e in page["upgrades"]["guide"]["changeEvents"]
    )
    recipe = c.call("/api/composition/resolve", data={"requested": ["demo@2.10.0"]})
    assert "step truncated" in str(recipe["warnings"])
    assert all(
        len(step["body"].encode()) <= 8192
        for row in recipe["composition"]["recipes"]
        for step in row["steps"]
    )


def search(c, worker):
    c.call("/api/search?q=orchard&libraries=a,b,c,d,e", 413)
    query = "/api/search?q=orchard&version=1.2.0"
    original = c.call(query + "&include=docs")
    assert (
        original["citations"]
        and original["citations"] == c.call(query + "&pathGlob=*.md")["citations"]
    )
    assert not c.call(query + "&pathGlob=*.txt")["citations"]
    assert (
        c.call(query + "&" + urlencode({"library": original["libraryId"]}))[
            "servedVersion"
        ]
        == "1.2.0"
    )
    assert c.call(query + "&language=vi")["citations"] == original["citations"]
    directory = Path(c.workspace, "duplicate")
    directory.mkdir()
    for src in Path(c.workspace, "docs").glob("*.md"):
        (directory / src.name).write_bytes(src.read_bytes())
    for v in ["1.2.0", "1.10.0", "1.9.0", "2026-12-30", "2.0.0-rc.1"]:
        job = c.call(
            "/api/jobs",
            201,
            {
                "kind": "ingest",
                "sourceKind": "local_dir",
                "locator": str(directory),
                "version": v,
            },
        )
        worker(c)
        assert c.call("/api/jobs/" + job["id"])["status"] == "done"
    assert (
        sql(
            c,
            "SELECT count(*) FROM library_versions WHERE raw_version='2026-12-30' AND is_prerelease=0",
            scalar=True,
        )
        == "1"
    )
    result = c.call(query)
    assert (
        result["status"] == "ambiguous"
        and result["libraryId"] is None
        and result["warnings"]
    )
    assert len({r["libraryId"] for r in result["citations"]}) == 2
    assert len({r["id"] for r in result["citations"]}) == len(result["citations"])
    assert c.call(query + "&limit=1")["status"] == "ambiguous"
    latest = c.call("/api/search?q=orchard")
    expected = set()
    for library in {r["libraryId"] for r in result["citations"]}:
        wanted = "1.2.0" if library == original["libraryId"] else "1.10.0"
        scoped = c.call(
            "/api/search?" + urlencode({"q": "orchard", "library": library})
        )
        assert scoped["servedVersion"] == wanted
        expected.update(
            (library, wanted, row["snapshotId"]) for row in scoped["citations"]
        )
    qualified = {
        (r["libraryId"], r["version"], r["snapshotId"]) for r in latest["citations"]
    }
    assert qualified == expected, f"per-library default citations: {qualified!r}"
    prerelease = c.call("/api/search?q=orchard&version=2.0.0-rc.1")
    assert prerelease["citations"] and {
        (r["libraryId"], r["version"]) for r in prerelease["citations"]
    } == {
        (library, "2.0.0-rc.1")
        for library, version, _ in expected
        if version == "1.10.0"
    }
