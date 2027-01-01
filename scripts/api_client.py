"""HTTP client and OAuth contract checks shared by the API release suite."""

import http.client
import json
from time import monotonic
from urllib.parse import parse_qs, urlencode, urlsplit

from api_validation import validate


class Client:
    def __init__(self, port):
        self.port = port
        self.origin = f"http://127.0.0.1:{port}"
        self.headers = {"Origin": self.origin}
        self.count = 0

    def call(
        self, path, status=200, data=None, method=None, form=False, token=None, **extra
    ):
        original = data
        headers = self.headers | extra
        if token is not None:
            headers = {"Authorization": "Bearer " + token}
        if data is not None:
            headers["Content-Type"] = (
                "application/x-www-form-urlencoded" if form else "application/json"
            )
            data = urlencode(data) if form else json.dumps(data)
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=15)
        verb = method or ("POST" if data is not None else "GET")
        started = monotonic()
        conn.request(verb, path, data, headers)
        response = conn.getresponse()
        self.last = response.headers
        raw = response.read()
        conn.close()
        self.elapsed = (monotonic() - started) * 1000
        label = f"{verb} {path.split('?')[0]}: {response.status}"
        try:
            payload = {} if response.status == 202 and not raw else json.loads(raw)
        except ValueError:
            raise AssertionError(label + " malformed JSON") from None
        if status != response.status:
            error = payload.get("error", {})
            code = error.get("code") if isinstance(error, dict) else error
            raise AssertionError(f"{label} expected {status}, error={code}")
        if "requestId" in payload:
            assert payload["requestId"] == self.last["X-Request-Id"], label
        validate(path, verb, original, payload, status)
        self.count += 1
        return payload


def oauth(c, client, redirect, deny_only=False):
    call = c.call
    verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
    authorize = {
        "response_type": "code",
        "client_id": client,
        "redirect_uri": redirect,
        "code_challenge": "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
        "code_challenge_method": "S256",
        "scope": "mcp:read",
        "state": "test state",
        "resource": c.origin + "/mcp",
    }

    def start(status=302, **changes):
        return call("/oauth/authorize?" + urlencode(authorize | changes), status)

    start(400, redirect_uri=redirect + "x")
    assert not c.last.get("Location")
    start(resource=c.origin + "/wrong")
    assert "invalid_target" in c.last["Location"]
    start(scope="openid")
    assert "invalid_scope" in c.last["Location"]

    def decide(action):
        request_id = start()["request_id"]
        assert c.last["Location"].endswith(
            "/connect/authorize?request_id=" + request_id
        )
        route = "/api/oauth/consent"
        pending = call(route + "?request_id=" + request_id)
        assert pending["client_id"] == client
        assert (
            "read-code" in pending["permitted_tools"]
            and "read-code" not in pending["default_tools"]
        )
        body = {"request_id": request_id, "action": action}
        if action == "approve":
            body["tool_config"] = {
                "allowlist": ["read-code"],
                "experimental": [],
                "allExperimental": False,
            }
        call(route, 403, body, **{"X-CSRF-Token": "wrong"})
        result = call(route, data=body)
        call(route, 400, body)
        query = parse_qs(urlsplit(result["redirect_url"]).query)
        assert query["iss"] == [c.origin] and query["state"] == ["test state"]
        return query

    if client == "configured":
        settings = "/api/admin/settings"
        call(settings, data={"allowedExperimentalTools": ["grep-code"]}, method="PUT")
        rid = start()["request_id"]
        route = "/api/oauth/consent"
        choices = call(route + "?request_id=" + rid)["permitted_tools"]
        assert "grep-code" in choices and "read-code" not in choices
        call(
            route,
            400,
            {
                "request_id": rid,
                "action": "approve",
                "tool_config": {"allowlist": ["read-code"]},
            },
        )
        call(route, data={"request_id": rid, "action": "deny"})
        call(settings, data={"allowedExperimentalTools": None}, method="PUT")
    assert decide("deny")["error"] == ["access_denied"]
    if deny_only:
        return

    def exchange():
        code = decide("approve")["code"][0]
        body = {
            "grant_type": "authorization_code",
            "client_id": client,
            "redirect_uri": redirect,
            "code": code,
            "code_verifier": verifier,
            "resource": c.origin + "/mcp",
        }
        assert (
            call("/oauth/token", 400, body | {"code_verifier": "z" * 43}, form=True)[
                "error"
            ]
            == "invalid_grant"
        )
        assert (
            call("/oauth/token", 400, body | {"resource": c.origin}, form=True)["error"]
            == "invalid_target"
        )
        result = call("/oauth/token", data=body, form=True)
        assert result["expires_in"] == 900 and "no-store" in c.last["Cache-Control"]
        assert call("/oauth/token", 400, body, form=True)["error"] == "invalid_grant"
        return result

    tokens = exchange()
    rpc(c, tokens["access_token"])
    refresh = {
        "grant_type": "refresh_token",
        "client_id": client,
        "refresh_token": tokens["refresh_token"],
    }
    rotated = call("/oauth/token", data=refresh, form=True)
    assert rotated["refresh_token"] != tokens["refresh_token"]
    rpc(c, rotated["access_token"])
    assert call("/oauth/token", 400, refresh, form=True)["error"] == "invalid_grant"
    rpc(c, rotated["access_token"], 401)
    tokens = exchange()
    for _ in range(2):
        call(
            "/oauth/revoke",
            data={"client_id": client, "token": tokens["refresh_token"]},
            form=True,
        )
    rpc(c, tokens["access_token"], 401)
    grants = [
        x
        for x in call("/api/credentials")["credentials"]
        if x["kind"] == "mcp_oauth_grant" and x["clientId"] == client
    ]
    assert grants and grants[0]["status"] == "active"
    assert (
        grants[0]["createdAt"]
        and "read-code" in grants[0]["effectiveTools"]
        and "diff-code" not in grants[0]["effectiveTools"]
    )
    detail = "/api/credentials/" + grants[0]["id"]
    call(
        detail + "/config",
        403,
        {
            "toolConfig": {
                "allowlist": ["diff-code"],
                "experimental": [],
                "allExperimental": False,
            }
        },
        method="PUT",
    )
    call(detail, method="DELETE")
    assert any(
        x["id"] == grants[0]["id"] and x["status"] == "revoked"
        for x in call("/api/credentials")["credentials"]
    )


def rpc(c, token, status=200, method="ping"):
    result = c.call(
        "/mcp", status, {"jsonrpc": "2.0", "id": 1, "method": method}, token=token
    )
    if status == 200:
        assert result["result"] == {}
        listing = c.call(
            "/mcp",
            data={"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
            token=token,
        )
        assert [item["name"] for item in listing["result"]["tools"]][:2] == [
            "resolve-library-id",
            "query-docs",
        ]
        c.call(
            "/mcp",
            202,
            {"jsonrpc": "2.0", "method": "notifications/initialized"},
            token=token,
        )
        c.call(
            "/mcp",
            202,
            {
                "jsonrpc": "2.0",
                "method": "notifications/cancelled",
                "params": {"requestId": 2},
            },
            token=token,
        )
    else:
        assert "resource_metadata=" in c.last["WWW-Authenticate"]
