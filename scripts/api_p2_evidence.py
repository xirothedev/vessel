"""Faithful P2 release-evidence and supplied npm workspace-lock regressions."""

import json

from api_catalog import sql


def release_notes(c):
    notes = [
        ("This release does not contain breaking changes.", "no"),
        ("No new breaking changes.", "no"),
        ("NO NEW BREAKING CHANGES!", "no"),
        ("This release does not introduce any breaking changes.", "no"),
        ("No fixes were needed. Breaking changes: remove legacy API.", "yes"),
        ("There may be breaking changes.", "unknown"),
        ("No breaking changes, but breaking changes are required.", "unknown"),
        ("BREAKING: remove legacy API.", "yes"),
        ("### BREAKING: remove legacy API.", "yes"),
        ("This is BREAKING: remove legacy API.", "yes"),
        ("No fixes were needed. ### BREAKING: remove legacy API.", "yes"),
        ("### No new BREAKING: changes.", "no"),
        ("This is not BREAKING: behavior is preserved.", "no"),
        ("### HEARTBREAKING: sad news.", "unknown"),
        ("Possibly BREAKING: check compatibility.", "unknown"),
        ("No breaking changes, but BREAKING: remove legacy API.", "unknown"),
    ]
    mismatches = []
    for index, (body, expected) in enumerate(notes):
        citation = f"p2-polarity-{index}.md"
        sql(
            c,
            f"""INSERT INTO release_entries(tenant_id,visibility,scope_key,library_id,version_id,title,body,source_url,extractor_version)
            VALUES ('local','private','local',501,501,'Notes','{body}','{citation}',1);""",
        )
        try:
            answer = c.call(
                "/api/upgrade/guide?libraryId=/npm/demo&fromVersion=1.0.0&toVersion=2.10.0&page=2"
            )
            events = [
                e
                for e in answer["upgrades"]["guide"]["changeEvents"]
                if e["citation"] == citation
            ]
            assert len(events) == 1
            if events[0]["breaking"] != expected:
                mismatches.append(index)
            assert events[0]["evidence"] == body
            assert citation in answer["upgrades"]["guide"]["citations"]
        finally:
            sql(c, f"DELETE FROM release_entries WHERE source_url='{citation}';")

    assert not mismatches, f"release polarity cases {mismatches}"


def manifest(path, name="consumer"):
    return {
        "path": path,
        "ecosystem": "npm",
        "content": json.dumps({"name": name, "dependencies": {"demo": "^2.0.0"}}),
    }


def root_lock(path, version="2.9.0"):
    return {
        "path": path,
        "ecosystem": "npm",
        "content": json.dumps(
            {
                "lockfileVersion": 3,
                "packages": {
                    "": {"workspaces": ["apps/*"]},
                    "apps/a": {
                        "name": "consumer",
                        "dependencies": {"demo": "^2.0.0"},
                    },
                    "apps/b": {
                        "name": "other",
                        "dependencies": {"demo": "^2.0.0"},
                    },
                    "node_modules/demo": {"version": version},
                },
            }
        ),
    }


def workspace_locks(c):
    endpoint = "/api/composition/resolve"
    for reverse in (False, True):
        manifests = [
            manifest("apps/a/package.json"),
            manifest("apps/b/package.json", "other"),
            manifest("second/apps/a/package.json"),
        ]
        locks = [
            root_lock("package-lock.json"),
            root_lock("second/package-lock.json", "2.10.0"),
        ]
        if reverse:
            manifests.reverse()
            locks.reverse()
        answer = c.call(endpoint, data={"manifests": manifests, "lockfiles": locks})
        comp = answer["composition"]
        assert len(comp["resolved"]) == 3
        for row, source in zip(comp["resolved"], manifests, strict=True):
            expected = "2.10.0" if source["path"].startswith("second/") else "2.9.0"
            lock = (
                "second/package-lock.json"
                if expected == "2.10.0"
                else "package-lock.json"
            )
            assert row["resolvedVersion"] == expected and row["lockfileResolved"]
            assert row["declaredSpecifier"] == "^2.0.0" and row["confidenceBp"] == 9000
            assert {source["path"], lock} <= set(row["citations"])
            assert row["documentationSnapshot"] == (
                "snapshot:501" if expected == "2.10.0" else "snapshot:502"
            )
            edge = next(e for e in comp["edges"] if e["sourcePath"] == source["path"])
            assert edge["lockPath"] == lock and edge["resolvedVersion"] == expected
            assert edge["sourceLine"] is None and edge["confidenceBp"] == 9000
    # Same-directory control remains supported without workspace association.
    direct = c.call(
        endpoint,
        data={
            "manifests": [manifest("package.json")],
            "lockfiles": [root_lock("package-lock.json")],
        },
    )
    assert direct["composition"]["resolved"][0]["resolvedVersion"] == "2.9.0"
    for member in [
        manifest("apps/absent/package.json"),
        manifest("apps/a/package.json", "wrong-identity"),
    ]:
        unknown = c.call(
            endpoint,
            data={"manifests": [member], "lockfiles": [root_lock("package-lock.json")]},
        )
        row = unknown["composition"]["resolved"][0]
        assert row["resolvedVersion"] is None and not row["lockfileResolved"]
        assert unknown["warnings"]
        assert unknown["composition"]["edges"][0]["lockPath"] is None
    rejected = c.call(
        endpoint,
        409,
        {
            "manifests": [manifest("apps/a/package.json")],
            "lockfiles": [
                root_lock("package-lock.json"),
                root_lock("package-lock.json"),
            ],
        },
    )
    assert "ambiguous" in rejected["error"]["message"].lower()
