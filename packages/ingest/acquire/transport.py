"""One worker-owned request context. No proxies, redirects, cookies or auth."""

import http.client
import ipaddress
import json
import re
import socket
import ssl
from collections.abc import Callable
from typing import Any
from urllib.parse import urlsplit


class Failure(Exception):
    def __init__(self, code, retry=False):
        self.code, self.retry = code, retry


def require(condition, code="invalid_response"):
    if not condition:
        raise Failure(code)


def transient_status(status):
    return status in (408, 425, 429) or status >= 500


def clean(value):
    require(isinstance(value, str))
    return re.sub(r"[\x00-\x08\x0b-\x1f\x7f-\x9f]", "", value.replace("\r\n", "\n"))


def origin(url):
    require(
        len(url) <= 4096 and re.fullmatch(r"[!-~]+", url) and "\\" not in url,
        "invalid_url",
    )
    parts = urlsplit(url)
    require(
        parts.hostname
        and not parts.fragment
        and re.fullmatch(r"[a-z0-9.-]+(:[0-9]+)?", parts.netloc),
        "invalid_url",
    )
    return f"{parts.scheme}://{parts.netloc}"


def safe_path(path):
    return (
        len(path) <= 1024
        and re.fullmatch(r"[a-zA-Z0-9._@+~/-]+", path)
        and not {"", ".", ".."}.intersection(path.split("/"))
    )


def check_source(ctx):
    url = ctx.job["locator"]
    require(origin(url) in ctx.cfg["allowed_origins"], "origin_denied")
    parts = urlsplit(url)
    require(
        "?" not in url
        and "#" not in url
        and (parts.path in ("", "/") or safe_path(parts.path[1:].removesuffix("/"))),
        "invalid_url",
    )
    return url


class PublicHTTPS(http.client.HTTPSConnection):
    # CPython's HTTPConnection.connect calls this instance hook before TLS.
    _create_connection: Callable[..., socket.socket]

    def __init__(self, host: str, target: str):
        super().__init__(host, 443, timeout=4, context=ssl.create_default_context())
        if not hasattr(self, "_create_connection"):
            raise Failure("unsupported_python")
        self._create_connection = lambda address, *args: socket.create_connection(
            (target, 443), *args
        )


def connection(parts, fixture, sidecar):
    if fixture:
        require(
            parts.scheme == "http" and parts.hostname == "127.0.0.1" and parts.port,
            "fixture_only",
        )
    elif not sidecar:
        require(parts.scheme == "https" and parts.port in (None, 443), "https_required")
    require(parts.scheme in ("https", "http"), "invalid_scheme")
    client = (
        http.client.HTTPSConnection
        if parts.scheme == "https"
        else http.client.HTTPConnection
    )
    if not fixture and not sidecar:
        # Resolve once; keep the original hostname for TLS verification and Host.
        addresses = socket.getaddrinfo(parts.hostname, 443, type=socket.SOCK_STREAM)
        for entry in addresses:
            addr = ipaddress.ip_address(entry[4][0])
            require(
                addr.is_global and not addr.is_multicast and not addr.is_reserved,
                "origin_denied",
            )
        return PublicHTTPS(parts.hostname, str(addresses[0][4][0]))
    return client(parts.hostname, parts.port, timeout=4)


class Context:
    def __init__(self, job):
        self.job = job
        self.cfg = job["config"]
        self.state = json.loads(job["cursor"] or "{}")
        self.out: dict[str, Any] = {
            "error": "",
            "retryable": False,
            "cursor": "",
            "active": "",
            "items": [],
            "relations": [],
            "commit": "",
            "version": "",
            "version_source": "",
            "date": "",
            "date_source": "",
            "spec": "",
            "warning": "",
            "notices": [],
            "requests": 0,
            "bytes": 0,
            "attempts": 0,
            "failures": 0,
            "duplicates": 0,
        }
        self.etag = self.modified = ""

    def more(self, **fields):
        self.state.update(fields)
        cursor = json.dumps(self.state, separators=(",", ":"))
        require(len(cursor) <= 95000, "cursor_limit")
        self.out["cursor"] = cursor

    def charge(self, size):
        require(size <= self.remaining(), "byte_limit")
        self.out["bytes"] += size

    def remaining(self):
        return self.job["remaining"] - self.out["bytes"]

    def fetch(
        self,
        url,
        *,
        method="GET",
        payload=None,
        sidecar=False,
        robots=False,
        limit=8388608,
    ):
        base = origin(url)
        if sidecar:
            require(base == self.cfg["firecrawl"], "invalid_sidecar")
        parts = urlsplit(url)
        cap = min(limit, self.remaining())
        if method == "DELETE":
            cap = 65536
        require(cap > 0, "byte_limit")
        headers = {"User-Agent": "Vessel/1", "Accept-Encoding": "identity"}
        body = None
        if payload is not None:
            body = json.dumps(payload).encode()
            headers["Content-Type"] = "application/json"
        conn = connection(parts, self.cfg["test_loopback"], sidecar)
        self.out["requests"] += 1
        try:
            conn.request(method, url[len(base) :] or "/", body, headers)
            with conn.getresponse() as response:
                status = response.status
                if status == 404 and robots:
                    return b""
                if transient_status(status):
                    raise Failure("upstream_busy", True)
                if 300 <= status < 400:
                    raise Failure("redirect_denied")
                require(status != 404, "source_missing")
                require(status in (200, 201, 202, 204), "access_denied")
                require(
                    response.getheader("Content-Encoding", "identity").lower()
                    == "identity",
                    "unsupported_encoding",
                )
                require(response.length is None or response.length <= cap, "byte_limit")
                data = response.read(cap + 1)
                require(len(data) <= cap, "byte_limit")
                require(not response.length, "truncated_response")
                if method != "DELETE":
                    self.charge(len(data))
                self.etag = clean(response.getheader("ETag", ""))[:256]
                self.modified = clean(response.getheader("Last-Modified", ""))[:128]
                return data
        finally:
            conn.close()

    def api(self, url, **kwargs):
        value = json.loads(self.fetch(url, **kwargs))
        require(isinstance(value, dict))
        return value

    def item(self, path, title, content, evidence, **fields):
        row = {
            "path": path,
            "title": clean(title).strip()[:512] or path,
            "content": content if fields.get("blob") else clean(content),
            "evidence": evidence,
            "etag": self.etag,
            "modified": self.modified,
            "size": len(content.encode()),
            "binary": False,
            "has_nul": False,
            "blob": "",
            "mode": "",
            "details": "",
            "method": "",
            "operation_id": "",
            "summary": "",
            "description": "",
            "parameters": [],
        }
        row.update(fields)
        self.out["items"].append(row)


def network_error(error):
    return (
        Failure("tls_verification")
        if isinstance(error, ssl.SSLError)
        else Failure("transport", True)
    )
