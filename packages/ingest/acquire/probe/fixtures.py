"""Synthetic HTTP fixtures. No network except the bound IPv4 loopback port."""

import base64
import hashlib
import io
import json
import secrets
import tarfile
import threading
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import yaml

DATE = "2025-01-01T00:00:00.000Z"
COMMIT = "a" * 40
TREE = "b" * 40
SPEC = {
    "openapi": "3.1.0",
    "info": {"version": "1.2.3", "title": "Fixture"},
    "paths": {
        "/pets": {
            "get": {
                "operationId": "listPets",
                "summary": "List pets",
                "responses": {"200": {"description": "ok"}},
                "parameters": [{"name": "page", "in": "query"}],
            }
        }
    },
    "components": {"schemas": {"x": {"$ref": "https://invalid.example/ignored"}}},
}


def tarball():
    stream = io.BytesIO()
    with tarfile.open(fileobj=stream, mode="w:gz") as tar:
        for name, content in [
            ("package.json", b'{"name":"demo","version":"1.2.3"}'),
            ("README.md", b"# Exact release"),
            ("scripts/run.js", b"ignored"),
        ]:
            entry = tarfile.TarInfo("package/" + name)
            entry.size = len(content)
            tar.addfile(entry, io.BytesIO(content))
    return stream.getvalue()


def routes(origin):
    data = tarball()
    integrity = "sha512-" + base64.b64encode(hashlib.sha512(data).digest()).decode()
    release = {
        "name": "demo",
        "version": "1.2.3",
        "dependencies": {"other": "^2"},
        "dist": {"tarball": origin + "/demo.tgz", "integrity": integrity},
    }
    api = "/repos/org/demo"
    files: list[dict[str, object]] = []
    paths = {
        "/demo": {
            "name": "demo",
            "time": {"1.2.3": DATE},
            "readme": "WRONG RELEASE",
            "versions": {"1.2.3": release},
        },
        "/demo.tgz": data,
        "/spec.json": SPEC,
        "/spec.yaml": yaml.safe_dump(SPEC).encode(),
        "/empty": b"{}",
        "/robots.txt": b"User-agent: *\nDisallow: /1.2.3/private\n",
        "/1.2.3/": b'<title>Intro</title><h1>New</h1><script>ignored()</script><a href="guide?x=1">Guide</a><a href="guide">Guide</a><a href="/1.2.30/">Other</a><a href="login">Login</a>',
        "/1.2.3/guide": b'<h2>Guide</h2><p>Install it</p><a href="more">More</a>',
        api + "/commits/v1": {
            "sha": COMMIT,
            "commit": {"committer": {"date": DATE}, "tree": {"sha": TREE}},
        },
        api + "/git/trees/" + TREE + "?recursive=1": {
            "sha": TREE,
            "tree": files,
            "truncated": False,
        },
        "/v2/crawl": {"success": True, "id": "crawl-1"},
        "/v2/crawl/crawl-1/errors": {"errors": [], "robotsBlocked": []},
        "/v2/crawl/crawl-1": {
            "status": "completed",
            "next": origin + "/v2/crawl/crawl-1?skip=1",
            "data": [
                {"markdown": "# Sidecar", "metadata": {"sourceURL": origin + "/1.2.3/"}}
            ],
        },
        "/v2/crawl/crawl-1?skip=1": {
            "status": "completed",
            "data": [
                {
                    "markdown": "# Page two",
                    "metadata": {"sourceURL": origin + "/1.2.3/guide"},
                }
            ],
        },
    }
    for path, raw in [
        ("README.md", b"# Git guide"),
        ("src/main.ts", b"export const result = 2"),
        ("src/client.ts", b"// @generated\r\nexport const generated = true"),
        ("src/late.ts", b"x" * 399 + "🍎".encode() + b"y" * 30 + b"DO NOT EDIT"),
        ("src/large.ts", b"x" * 1048577),
        ("src/data.ts", b"a\0b"),
        ("vendor/x.ts", b"ignored"),
        ("image.bin", b"\0"),
    ]:
        blob = hashlib.sha1(f"blob {len(raw)}\0".encode() + raw).hexdigest()
        files.append(
            {
                "type": "blob",
                "mode": "100644",
                "path": path,
                "size": len(raw),
                "sha": blob,
            }
        )
        paths[api + "/git/blobs/" + blob] = {
            "sha": blob,
            "encoding": "base64",
            "content": base64.b64encode(raw).decode(),
        }
    return paths


@contextmanager
def service():
    calls = []

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length)) if length else None
            calls.append(
                (self.command, self.path, body, self.headers.get("Authorization"))
            )
            value = paths.get(self.command + " " + self.path, paths.get(self.path, 404))
            if callable(value):
                value = value()
            status = value if isinstance(value, int) else 200
            data = value if isinstance(value, bytes) else json.dumps(value).encode()
            self.send_response(status)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("ETag", '"fixture"')
            self.end_headers()
            self.wfile.write(data)

        do_POST = do_DELETE = do_GET

    for _ in range(20):
        try:
            server = ThreadingHTTPServer(
                ("127.0.0.1", 41000 + secrets.randbelow(16000)), Handler
            )
            break
        except OSError:
            continue
    else:
        raise RuntimeError("No free fixture port")
    with server:
        origin = f"http://127.0.0.1:{server.server_port}"
        paths = routes(origin)
        thread = threading.Thread(target=server.serve_forever)
        thread.start()
        try:
            yield origin, paths, calls
        finally:
            server.shutdown()
            thread.join()
