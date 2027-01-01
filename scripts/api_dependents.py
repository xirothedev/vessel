"""Dependents seam HTTP controls; Client.call validates the actual OpenAPI schema."""

from urllib.parse import urlencode


def seed(c, sql):
    statements = []

    def add(table, cols, values, owner="public"):
        tenant = "NULL" if owner == "public" else f"'{owner}'"
        visibility = "public" if owner == "public" else "private"
        key = "public" if owner == "public" else "t:" + owner
        statements.append(
            f"INSERT INTO {table}(tenant_id,visibility,scope_key,{cols}) "
            f"VALUES ({tenant},'{visibility}','{key}',{values});"
        )

    for owner in ("dep-a", "dep-b"):
        statements.append(
            f"INSERT INTO tenants(tenant_key,status) VALUES ('{owner}','active');"
        )
    for ident, name, owner in (
        (8701, "a1-target", "public"),
        (8702, "a1-source", "public"),
        (8703, "a1-private-a", "dep-a"),
        (8704, "a1-private-b", "dep-b"),
    ):
        add(
            "libraries",
            "id,canonical_id,ecosystem,package_name",
            f"{ident},'/npm/{name}','npm','{name}'",
            owner,
        )
    for ident, label in ((8701, "5.0.0"), (8702, "6.0.0"), (8703, "7.0.0")):
        add(
            "library_versions",
            "id,library_id,raw_version,normalized_version,is_prerelease",
            f"{ident},8701,'{label}','{label}',0",
        )
        if ident == 8703:
            continue
        completeness = "partial" if ident == 8702 else "complete"
        add(
            "snapshots",
            "id,library_id,version_id,source_set_key,schema_version,extractor_version,chunker_version,completeness,reason,document_count,chunk_count",
            f"{ident},8701,{ident},'a1',1,1,1,'{completeness}','page limit',0,0",
        )
        add(
            "active_snapshots",
            "library_id,version_id,snapshot_id",
            f"8701,{ident},{ident}",
        )
    for ident, source, label, owner in (
        (8711, 8702, "1.0.0", "public"),
        (8712, 8702, "2.0.0", "public"),
        (8721, 8703, "3.0.0", "dep-a"),
        (8731, 8704, "4.0.0", "dep-b"),
    ):
        add(
            "library_versions",
            "id,library_id,raw_version,normalized_version,is_prerelease",
            f"{ident},{source},'{label}','{label}',0",
            owner,
        )
        kind = "peer" if ident == 8711 else "dev"
        add(
            "package_relations",
            "source_library_id,source_version_id,target_library_id,target_package,target_ecosystem,relation_kind,specifier,resolved_version,citation,provenance",
            f"{source},{ident},8701,'a1-target','npm','{kind}','^5','5.0.0','edge-{ident}.md','manifest'",
            owner,
        )
    add(
        "library_aliases",
        "alias,alias_kind,library_id,active,revision",
        "'/org/a1','legacy',8701,1,1",
    )
    add(
        "library_aliases",
        "alias,alias_kind,library_id,active,revision",
        "'a1-choice','legacy',8701,1,1",
    )
    add(
        "library_aliases",
        "alias,alias_kind,library_id,active,revision",
        "'a1-choice','legacy',8702,1,1",
        "dep-a",
    )
    sql(c, "\n".join(statements))
    tokens = {}
    for owner in ("dep-a", "dep-b"):
        result = c.call(
            "/api/credentials",
            201,
            {
                "kind": "api_token",
                "label": "dependents fixture",
                "scopes": ["api:read"],
            },
        )
        ident = int(result["credential"]["id"])
        sql(
            c,
            f"UPDATE credentials SET tenant_id='{owner}',scope_key='t:{owner}' WHERE id={ident};",
        )
        tokens[owner] = result["secretOnce"]
    return tokens


def dependents(c, sql):
    tokens = seed(c, sql)
    route = "/api/catalog/npm/a1-target/dependents"

    def read(status=200, token=None, path=route, **query):
        return c.call(path + "?" + urlencode(query), status, token=token)

    # Coordinator correction: exact570d5ed has ZERO dependents REST calls, not
    # one zero-charge call. Keep that baseline; whole-surface/#31 billing is later.
    usage = c.call("/api/usage")["usage"]
    ledger_calls = sql(c, "SELECT count(*) FROM usage_ledger", scalar=True)
    ledger_charge = sql(
        c, "SELECT coalesce(sum(credits),0) FROM usage_ledger", scalar=True
    )
    before = c.count
    first = read(version="5.0.0", limit=1)
    cursor = first["paging"]["nextCursor"]
    assert cursor and first["version"] == first["servedVersion"] == "5.0.0"
    row = first["dependents"]["dependents"][0]
    assert row["version"] == "1.0.0" and row["resolvedVersion"] == "5.0.0"
    assert (
        row["citation"] == "edge-8711.md"
        and first["citations"][0]["path"] == row["citation"]
    )
    last = read(version="5.0.0", cursor=cursor, limit=1)
    assert last["dependents"]["dependents"][0]["version"] == "2.0.0"
    assert last["paging"]["nextCursor"] is None and not last["paging"]["truncated"]
    all_rows = read(limit=200)["dependents"]["dependents"]
    assert [r["version"] for r in all_rows] == ["1.0.0", "2.0.0"]
    own = read(token=tokens["dep-a"], version="5.0.0")["dependents"]["dependents"]
    assert [r["libraryId"] for r in own] == [
        "/npm/a1-source",
        "/npm/a1-source",
        "/npm/a1-private-a",
    ]
    other = read(token=tokens["dep-b"], version="5.0.0")["dependents"]["dependents"]
    assert [r["libraryId"] for r in other][-1] == "/npm/a1-private-b"
    for bad in ("0", "-1", "00", "bad"):
        assert read(400, cursor=bad)["error"]["code"] == "invalid_cursor"
    for query in ({}, {"version": "6.0.0"}):
        assert read(400, cursor=cursor, **query)["error"]["code"] == "invalid_cursor"
    assert (
        read(400, token=tokens["dep-a"], version="5.0.0", cursor=cursor)["error"][
            "code"
        ]
        == "invalid_cursor"
    )
    for limit in (0, 201, "bad"):
        assert read(400, limit=limit)["error"]["code"] == "invalid_request"
    alias = read(path="/api/catalog/org/a1@6.0.0/dependents", version="v5.0.0")
    assert alias["libraryId"] == "/npm/a1-target" and alias["servedVersion"] == "5.0.0"
    assert alias["requestedVersion"] == "v5.0.0" and alias["suffixVersion"] == "6.0.0"
    assert "version_override" in [w["code"] for w in alias["warnings"]]
    missing = read(404, version="99.0.0")["error"]
    assert (
        missing["code"] == "version_not_found"
        and missing["details"]["servedVersion"] is None
    )
    assert "5.0.0" in missing["details"]["availableVersions"]
    partial = read(version="6.0.0")
    assert partial["status"] == "partial" and partial["versionMatch"] == "exact"
    assert partial["dependents"]["dependents"] == [] and "page limit" in str(
        partial["warnings"]
    )
    pending = read(version="7.0.0")
    assert pending["status"] == "preparing" and pending["servedVersion"] is None
    assert pending["versionMatch"] == "none" and pending["retryAfterSeconds"] == 5
    assert pending["dependents"]["dependents"] == [] and pending["nextSteps"]
    ambiguous = read(token=tokens["dep-a"], path="/api/libraries/a1-choice/dependents")
    assert ambiguous["status"] == "ambiguous" and set(ambiguous["candidates"]) == {
        "/npm/a1-target",
        "/npm/a1-source",
    }
    sql(c, "ALTER TABLE package_relations RENAME TO a1_fault_relations;")
    try:
        for query in ({}, {"version": "5.0.0", "cursor": cursor}):
            assert read(500, **query)["error"]["code"] == "internal"
    finally:
        sql(c, "ALTER TABLE a1_fault_relations RENAME TO package_relations;")
    reads = c.count - before
    assert c.call("/api/usage")["usage"] == usage
    assert sql(c, "SELECT count(*) FROM usage_ledger", scalar=True) == ledger_calls
    assert (
        sql(c, "SELECT coalesce(sum(credits),0) FROM usage_ledger", scalar=True)
        == ledger_charge
    )
    print(
        f"Dependents: {reads} schema-validated HTTP controls; usage calls delta=0, charge delta=0; no method-unit accounting added"
    )
