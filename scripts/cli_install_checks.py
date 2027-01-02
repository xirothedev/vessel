"""Exercise only synthetic commands and isolated user directories."""

import fcntl
import json
import os
import subprocess
import sys
import tomllib
from pathlib import Path

V = Path(sys.argv[1])
ROOT = V.parent.parent
ALL = "claude-code,codex,opencode,cursor,vscode-copilot,antigravity-cli"


def snapshot(root):
    return {
        p.relative_to(root): (p.stat().st_ino, p.read_bytes() if p.is_file() else None)
        for p in root.rglob("*")
    }


def setup(home, origin, expected=0, tools=None):
    env = dict(os.environ, HOME=str(home), VESSEL_PUBLIC_ORIGIN=origin)
    if tools:
        env["PATH"] = f"{tools}:{env['PATH']}"
    args = [
        V,
        "setup",
        "--json",
        "--agents",
        ALL,
        "--mode",
        "hosted" if origin else "local",
    ]
    result = subprocess.run(args, check=False, capture_output=True, env=env, timeout=30)
    assert result.returncode == expected, result.returncode
    for key in ("OPENAI_API_KEY", "VESSEL_MCP_API_KEY"):
        assert env[key].encode() not in result.stdout + result.stderr
    return json.loads(result.stdout)


def origins():
    home = ROOT / "validate"
    home.mkdir()
    original = b'{ "keep":true }\n'
    (home / ".claude.json").write_bytes(original)
    before = snapshot(home)
    host = "https://docs.example.org"
    bad = [
        host + s
        for s in (
            ":no",
            ":0",
            ":65536",
            ":",
            ":-1",
            "?",
            "#",
            "//",
            "/path/",
            "\\a",
            "\n",
        )
    ]
    bad += [
        "http://docs.example.org",
        "http://localhost",
        "https://",
        "https://[::1]suffix",
        "https://bad host",
        "https://a..b",
        "https://@docs.example.org",
    ]
    marker = os.environ["VESSEL_MCP_API_KEY"]
    bad += [
        f"https://user:{marker}@docs.example.org",
        f"{host}?key={marker}",
        f"{host}#{marker}",
        f"{host}/{marker}",
    ]
    for origin in bad:
        assert setup(home, origin, 5)["error"]["code"] == "conflict"
        assert snapshot(home) == before
    for i, (origin, url) in enumerate(
        [
            ("HTTPS://DOCS.EXAMPLE.ORG:443/", host),
            (host + ":8443/", host + ":8443"),
            ("https://[::1]:443/", "https://[::1]"),
        ]
    ):
        if i:
            home = ROOT / f"valid{i}"
        agents = setup(home, origin)["agents"]
        assert len(agents) == 6 and all(a["status"] == "configured" for a in agents)
        saved = snapshot(home)
        assert all(a["status"] == "unchanged" for a in setup(home, url)["agents"])
        assert snapshot(home) == saved
        files = [data for _, data in saved.values() if data and data != original]
        assert len(files) == 6 and all(
            (url + "/mcp").encode() in data for data in files
        )
        if not i:
            assert (
                next(home.glob(".claude.json.vessel-backup-*")).read_bytes() == original
            )


def commands():
    tools = ROOT / "adapters"
    tools.mkdir()
    for name in ["claude", "opencode", "agy"]:
        path = tools / name
        path.write_text("""#!/usr/bin/env python3
import json, os, sys
from pathlib import Path
p=Path(sys.argv[0]); args=sys.argv[1:]; home=Path.home()
assert home==Path.cwd() and not any(k.endswith("_KEY") for k in os.environ)
assert args[0]=='mcp'
local=str(p.parent.parent/'bin/vessel-mcp')
url='https://docs.example.org/mcp'
remote=any(url in x for x in args)
if p.name=='claude':
    assert args[1:5]==['add-json','--scope','user','vessel']
    obj=json.loads(args[5]); dest=home/'.claude.json'
elif p.name=='opencode':
    assert args[1:]==['add','vessel','--global']+(['--url',url] if remote else ['--',local])
    obj={'type':'remote','url':url} if remote else {'type':'local','command':[local]}
    dest=home/'.config/opencode/opencode.json'
else:
    assert args[1:]==(['add','--type','http','vessel',url] if remote else ['add','vessel','--',local])
    obj={'serverUrl':url} if remote else {'command':local,'args':[]}
    dest=home/'.gemini/config/mcp_config.json'
with (p.parent/'calls').open('a') as log: print(p.name,file=log)
dest.parent.mkdir(parents=True,exist_ok=True)
if (p.parent/'wrong').exists() and p.name=='agy': obj={}
config={'mcp':{'servers':{'vessel':obj}}} if p.name=='opencode' else {'mcpServers':{'vessel':obj}}
dest.write_text(json.dumps(config))
""")
        path.chmod(0o700)
    home = ROOT / "native"
    (tools / "wrong").touch()
    assert setup(home, "", 5, tools)["agents"][-1]["status"] == "adapter_failed"
    assert not home.exists()
    (tools / "wrong").unlink()
    for origin in ("", "https://docs.example.org"):
        if origin:
            home = ROOT / "native-remote"
        setup(home, origin, tools=tools)
        saved = snapshot(home)
        calls = (tools / "calls").read_bytes()
        setup(home, "https://docs.example.org:invalid", 5, tools)
        assert (tools / "calls").read_bytes() == calls
        assert snapshot(home) == saved
        setup(home, origin, tools=tools)
        assert snapshot(home) == saved
        codex = tomllib.loads((home / ".codex/config.toml").read_text())["mcp_servers"][
            "vessel"
        ]
        assert codex == (
            {"url": origin + "/mcp"}
            if origin
            else {
                "command": str(V.parent / "vessel-mcp"),
                "env_vars": ["VESSEL_MCP_API_KEY"],
            }
        )
    assert (tools / "calls").read_text().splitlines() == [
        "claude",
        "opencode",
        "agy",
    ] * 3
    (tools / "agy").write_text("#!/bin/sh\nexit 1\n")
    setup(ROOT / "failed", "", 5, tools)
    assert not (ROOT / "failed").exists()


def check_idle():
    with (V.parent / ".vessel-check").open() as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
    assert not (V.parent / ".vessel-update").exists()


def launches():
    check_idle()
    before = snapshot(V.parent)
    for _ in range(2):
        subprocess.run([V, "help", "--json"], check=True, stdout=subprocess.DEVNULL)
        check_idle()
        assert snapshot(V.parent) == before
    updater = ["/bin/bash", V.parent / "vessel-update", "--background"]
    # An unchanged install must still authenticate metadata; a failed background
    # command alone must not masquerade as a successful no-op.
    manifest = ROOT / "release/SHA256SUMS.txt"
    signed = manifest.read_bytes()
    try:
        manifest.write_bytes(signed + b"\ninvalid metadata\n")
        result = subprocess.run(updater, capture_output=True, check=False, timeout=20)
        assert result.returncode == 1
        assert snapshot(V.parent) == before
    finally:
        manifest.write_bytes(signed)
    subprocess.run(updater, capture_output=True, check=True, timeout=20)
    assert snapshot(V.parent) == before
    helper = V.parent / "vessel-remote.py"
    helper.write_bytes(b"damaged")
    subprocess.run([V, "help", "--json"], check=True, stdout=subprocess.DEVNULL)
    check_idle()
    assert helper.read_bytes() == before[Path(helper.name)][1]


if sys.argv[2] == "setup":
    origins()
    commands()
else:
    launches()
