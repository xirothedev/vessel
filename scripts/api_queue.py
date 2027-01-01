"""Queue admission and transaction regressions on the live API."""

from concurrent.futures import ThreadPoolExecutor

from api_catalog import sql


def queue_checks(c, second):
    path = "/api/admin/jobs/"
    reason = {"reason": "fixture maintenance"}
    body = {
        "kind": "ingest",
        "sourceKind": "registry",
        "locator": "npm/demo",
        "version": "6.0.0",
    }
    created = c.call("/api/jobs", 201, body)
    ident = int(created["id"])
    retry = reason | {"id": str(ident)}
    cancel = reason | {"ids": [str(ident)]}
    for action, data in [("cancel", cancel), ("retry", retry), ("pause", reason)]:
        c.call(path + action, 400, {k: v for k, v in data.items() if k != "reason"})
        c.call(path + action, 400, data | {"reason": " "})
    c.call(path + "retry", 409, retry)
    c.call("/api/jobs?status=paused", 400)
    for status in ["superseded", "partial"]:
        sql(c, f"UPDATE ingestion_jobs SET state='{status}' WHERE id={ident};")
        assert c.call("/api/jobs?status=" + status)["jobs"][0]["status"] == status
        if status == "superseded":
            c.call(path + "retry", 409, retry)
    original = c.call(f"/api/jobs/{ident}")

    def counts():
        return [
            sql(c, "SELECT count(*) FROM " + table, scalar=True)
            for table in ("ingestion_jobs", "ingestion_job_attempts", "audit_events")
        ]

    # Race two distinct transitions. Both serialized orders refuse admission.
    for previous, action, code in [
        ("drain", "pause", "queue_paused"),
        ("pause", "drain", "queue_draining"),
    ]:
        c.call(path + previous, data=reason)
        before = counts()
        with ThreadPoolExecutor(max_workers=2) as pool:
            control = pool.submit(c.call, path + action, 200, reason)
            admission = pool.submit(second.call, "/api/jobs", 429, body)
            control.result()
            assert admission.result()["error"]["code"] in {
                "queue_paused",
                "queue_draining",
            }
        assert counts() == [*before[:2], str(int(before[2]) + 1)]
        before = counts()
        c.call(path + action, data=reason)
        for route, data in [("/api/jobs", body), (path + "retry", retry)]:
            err = second.call(route, 429, data)["error"]
            assert err["code"] == code and err["details"]["retryAfterSeconds"] == 5
            assert second.last["Retry-After"] == "5"
        assert counts() == before
    c.call(path + "resume", data=reason)
    sql(c, "ALTER TABLE audit_events RENAME TO unavailable_audit;")
    try:
        count = sql(c, "SELECT count(*) FROM ingestion_jobs", scalar=True)
        c.call(path + "retry", 500, retry)
        assert sql(c, "SELECT count(*) FROM ingestion_jobs", scalar=True) == count
    finally:
        sql(c, "ALTER TABLE unavailable_audit RENAME TO audit_events;")
    fresh = second.call(path + "retry", data=retry)
    assert (
        fresh["retryOf"] == str(ident)
        and fresh["id"] != str(ident)
        and fresh["attempts"] == 0
    )
    assert c.call(f"/api/jobs/{ident}") == original
    c.call(path + "retry", 409, retry)
    other = c.call("/api/jobs", 201, body | {"version": "6.0.1"})
    running = int(other["id"])
    sql(c, f"UPDATE ingestion_jobs SET state='running' WHERE id={running};")
    ids = [fresh["id"], other["id"], str(ident)]
    sql(c, "ALTER TABLE audit_events RENAME TO unavailable_audit;")
    try:
        err = c.call(path + "cancel", 500, reason | {"ids": ids})["error"]
        assert err["code"] == "internal" and "restore the store" in err["message"]
        assert c.call("/api/jobs/" + fresh["id"])["status"] == "queued"
        assert c.call("/api/jobs/" + other["id"])["status"] == "running"
    finally:
        sql(c, "ALTER TABLE unavailable_audit RENAME TO audit_events;")
    c.call(path + "cancel", 404, reason | {"ids": ids + ["999999"]})
    assert c.call("/api/jobs/" + fresh["id"])["status"] == "queued"
    result = c.call(path + "cancel", data=reason | {"ids": ids})
    assert (
        result["affected"] == 2
        and result["queuedCancelled"]
        == result["runningRequested"]
        == result["cancelled"]
        == 1
    )
    before = counts()
    assert second.call(path + "cancel", data=reason | {"ids": ids})["affected"] == 0
    assert counts() == before
    assert (
        sql(
            c,
            f"SELECT count(*) FROM audit_events WHERE action='job.retry' AND target_id='{ident}' AND reason='fixture maintenance' AND scope_key='local' AND actor<>''",
            scalar=True,
        )
        == "1"
    )
    sql(c, f"UPDATE ingestion_jobs SET state='cancelled' WHERE id={running};")
