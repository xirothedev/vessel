"""Bearer-only REST client for shared deployments. Never follow redirects or echo server errors."""

import base64
import http.client
import json
import os
import sys
from urllib.parse import urlencode, urlsplit


def error(code, message):
    print(
        json.dumps(
            {
                "schemaVersion": "1",
                "ok": False,
                "error": {"code": code, "message": message},
            }
        )
    )
    sys.exit(0)  # Blood maps the envelope to CLI_EXIT_CODES.


def option(name):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else None


def call(path, data=None):
    url = urlsplit(os.environ["VESSEL_API_URL"])
    if (
        url.username is not None
        or url.path not in ("", "/")
        or url.query
        or url.fragment
        or not url.hostname
    ):
        raise ValueError
    if url.scheme == "https":
        transport = http.client.HTTPSConnection
    elif url.scheme == "http" and url.hostname in ("localhost", "127.0.0.1", "::1"):
        transport = http.client.HTTPConnection
    else:
        raise ValueError
    token = os.getenv("VESSEL_API_TOKEN")
    if not token:
        error("unauthorized", "Set a scoped VESSEL_API_TOKEN")
    conn = transport(url.hostname, url.port, timeout=20)
    headers = {"Authorization": "Bearer " + token, "Content-Type": "application/json"}
    conn.request(
        "POST" if data is not None else "GET",
        "/api/" + path,
        json.dumps(data) if data is not None else None,
        headers,
    )
    response = conn.getresponse()
    body = response.read(4 << 20).decode()
    if token in body:
        raise ValueError
    result = json.loads(body)
    if not isinstance(result, dict):
        raise TypeError
    if not 200 <= response.status < 300:
        code = result.get("error", {}).get("code", "temporarily_unavailable")
        if (
            not isinstance(code, str)
            or not code.replace("_", "").isalpha()
            or len(code) > 48
        ):
            code = "internal"
        if (
            code == "invalid_cursor"
            and path.startswith("libraries/")
            and not option("--cursor")
        ):
            error(
                "temporarily_unavailable",
                "Check the dependents Store and database health",
            )
        if (
            code == "internal"
            and result.get("error", {}).get("message") == "store unavailable"
        ):
            error("temporarily_unavailable", "Check API database health")
        error(code, "Check API permissions, job status and requested versions")
    return result


def request(args):
    name, sub = args[0], args[1] if len(args) > 1 else ""
    if name == "library":
        encoded = base64.urlsafe_b64encode(args[2].encode()).decode().rstrip("=")
        params = {
            k: option("--" + k)
            for k in ("version", "cursor", "limit")
            if option("--" + k)
        }
        return call(f"libraries/~{encoded}/dependents?" + urlencode(params))
    if name == "upgrade":
        query = {"libraryId": args[2], "fromVersion": option("--from")}
        if option("--to"):
            query["toVersion"] = option("--to")
        guide = call("upgrade/guide?" + urlencode(query))
        if not guide["upgrades"]["guide"]["changes"]:
            encoded = base64.urlsafe_b64encode(args[2].encode()).decode().rstrip("=")
            snapshot = call(
                f"libraries/~{encoded}?" + urlencode({"version": query["fromVersion"]})
            )
            if snapshot["status"] == "ok":
                error(
                    "preparing",
                    "No change evidence yet; check job status and retry after indexing",
                )
            error(
                "source_not_indexed",
                "Request indexing in Vessel, then retry the upgrade query",
            )
        return guide
    if name == "job":
        if sub == "list":
            return call("admin/jobs")
        if sub == "bulk-cancel":
            call("admin/diagnostics")
            error(
                "temporarily_unavailable",
                "Filtered cancellation requires the shared audited API",
            )
        job_id = option("--id")
        if not job_id or not job_id.isdecimal():
            raise ValueError
        if sub == "status":
            return call("jobs/" + job_id)
        if sub in ("cancel", "retry"):
            call("admin/diagnostics")
            error(
                "temporarily_unavailable",
                "Shared job changes require an API with audited admission and transition counts; use the local operator on a private deployment",
            )
    if name == "queue" and sub in ("pause", "resume", "drain"):
        result = call("admin/jobs/" + sub, {"reason": option("--reason")})
        if (
            result.get("state")
            != {"pause": "paused", "resume": "running", "drain": "draining"}[sub]
        ):
            error(
                "conflict",
                "Check queue status before retrying; API did not confirm the requested state",
            )
        result["warnings"] = [
            {
                "code": "audit_reason_unconfirmed",
                "message": "This API revision uses a fixed queue audit reason",
            }
        ]
        return result
    if name == "queue" and sub == "estimate":
        return call("admin/diagnostics")["diagnostics"]["queue"]
    if name == "diagnostics" and sub == "audit":
        return call("admin/audit")
    if name == "doctor" or (
        name in ("diagnostics", "runtime", "queue") and sub == "status"
    ):
        result = call("admin/diagnostics")
        diag = result["diagnostics"]
        if (
            diag.get("ok") is not True
            or diag.get("schema", {}).get("migrated") is not True
        ):
            error(
                "preparing",
                "Check database health and migrations with the deployment operator",
            )
        result["ok"] = True
        return result
    error(
        "invalid_request",
        "Select a supported API operation; lifecycle commands require local operator access",
    )


try:
    response = request(sys.argv[1:])
    response.setdefault("schemaVersion", "1")
    print(json.dumps(response))
except (
    ValueError,
    OSError,
    KeyError,
    TypeError,
    AttributeError,
    http.client.HTTPException,
):
    error("temporarily_unavailable", "Check VESSEL_API_URL, TLS and API availability")
