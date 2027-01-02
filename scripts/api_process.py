"""Isolated loopback processes for the release HTTP contract suite."""

import os
import socket
import subprocess
import sys
from contextlib import contextmanager
from pathlib import Path
from time import monotonic


def free_port():
    while True:
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
            if not 39180 <= port <= 39500:
                return port


@contextmanager
def serve(c, config, root, log):
    start = monotonic()
    server = subprocess.Popen(
        [Path(sys.argv[1]).resolve()], cwd=root, env=config, stdout=log, stderr=log
    )
    try:
        while True:
            try:
                c.call("/api/healthz")
                break
            except ConnectionRefusedError:
                assert server.poll() is None and monotonic() - start < 15, (
                    "API startup failed"
                )
        c.startup = (monotonic() - start) * 1000
        c.pid = server.pid
        yield
    finally:
        server.terminate()
        server.wait(timeout=12)
    assert server.returncode == 0


def worker(c):
    tick = os.getenv("VESSEL_TEST_WORKER")
    assert tick, "set VESSEL_TEST_WORKER to the vessel_worker.fixture.main binary"
    env = {"PATH": os.environ["PATH"], "VESSEL_API_FIXTURE_DB": c.db}
    for key in ("VESSEL_TEST_PG_APP_URL", "VESSEL_TEST_PG_APP_ROLE"):
        if key in os.environ:
            env[key] = os.environ[key]
    run = subprocess.run(
        [tick], env=env, cwd=c.workspace, check=False, capture_output=True, timeout=15
    )
    assert run.returncode == 0, "worker tick failed"
