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
        if sub == "guide":
            return guide
        cited = [c for c in guide["upgrades"]["guide"]["changes"] if c.get("citation")]
        if not cited:
            error("source_not_indexed", "Request indexing for this release range")
        # Use only the authenticated guide; never accept evidence supplied on argv.
        guide["upgrades"]["preview"] = {
            "targetLibrary": query.pop("libraryId"),
            **query,
            "applyAvailable": False,
            "targetEcosystem": args[2].partition(":")[0] if ":" in args[2] else "npm",
            "summary": "Review the cited release changes before planning.",
            "evidenceRefs": ["change:" + c["id"] for c in cited],
            "citations": [c["citation"] for c in cited],
            "findings": [c["summary"] for c in cited if c.get("summary")],
            "warnings": [],
            "unknowns": [],
            "nextSteps": ["Review the cited changes"],
        }
        return guide
    if name == "job":
        if sub == "list":
            return call("admin/jobs")
        job_id = option("--id")
        if not job_id or not job_id.isdecimal():
            raise ValueError
        if sub == "status":
            return call("jobs/" + job_id)
        if sub in ("cancel", "retry"):
            return call(
                "admin/jobs/" + sub,
                {"ids": [job_id]} if sub == "cancel" else {"id": job_id},
            )
    if name == "queue" and sub in ("pause", "resume", "drain"):
        return call("admin/jobs/" + sub, {})
    if name == "queue" and sub == "estimate":
        return call("admin/diagnostics")["diagnostics"]["queue"]
    if name == "diagnostics" and sub == "audit":
        return call("admin/audit")
    if name == "doctor" or (
        name in ("diagnostics", "runtime", "queue") and sub == "status"
    ):
        return call("admin/diagnostics")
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
