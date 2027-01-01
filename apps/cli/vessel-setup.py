"""User-side MCP config adapters. No credential value is needed to configure OAuth or stdio."""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import tomllib
from ipaddress import IPv4Address, IPv6Address
from pathlib import Path
from urllib.parse import urlsplit

HOME = Path.home()
CONFIG = Path(os.getenv("XDG_CONFIG_HOME", HOME / ".config"))
CODE = HOME / "Library/Application Support" if sys.platform == "darwin" else CONFIG
AGENTS = {
    "claude-code": (HOME / ".claude.json", ("mcpServers",)),
    "codex": (HOME / ".codex/config.toml", ("mcp_servers",)),
    "opencode": (CONFIG / "opencode/opencode.json", ("mcp", "servers")),
    "cursor": (HOME / ".cursor/mcp.json", ("mcpServers",)),
    "vscode-copilot": (CODE / "Code/User/mcp.json", ("servers",)),
    "antigravity-cli": (HOME / ".gemini/config/mcp_config.json", ("mcpServers",)),
}


COMMANDS = dict(
    zip(
        AGENTS,
        ("claude", "codex", "opencode", "cursor", "code", "agy"),
        strict=True,
    )
)


def endpoint(origin):
    # urlsplit strips some controls and defers port validation until .port.
    if not origin.isascii() or any(ord(c) <= 32 or c in "?#\\%@" for c in origin):
        raise ValueError
    parsed = urlsplit(origin)
    host, port = parsed.hostname, parsed.port
    if parsed.scheme != "https" or not host or parsed.path not in ("", "/"):
        raise ValueError
    if port == 0 or parsed.netloc.endswith(":"):
        raise ValueError
    if ":" in host:
        if not re.fullmatch(r"\[[0-9a-fA-F:.]+\](?::[0-9]+)?", parsed.netloc):
            raise ValueError
        host = f"[{IPv6Address(host)}]"
    else:
        labels = host.removesuffix(".").split(".")
        if len(host) > 253 or not all(
            re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", s) for s in labels
        ):
            raise ValueError
        if re.fullmatch(r"[0-9]+|0x[0-9a-f]*", labels[-1]):
            host = str(IPv4Address(host))
    suffix = f":{port}" if port not in (None, 443) else ""
    return f"https://{host}{suffix}/mcp"


def stage(agent, desired, url):
    # Generate only the new entry in an empty home. Never give agents a live
    # config, credentials or the caller's working directory.
    tool = shutil.which(COMMANDS[agent])
    if not tool or agent not in ("claude-code", "opencode", "antigravity-cli"):
        return
    local = str(Path(__file__).with_name("vessel-mcp"))
    if agent == "claude-code":
        args = ["add-json", "--scope", "user", "vessel", json.dumps(desired)]
    elif agent == "opencode":
        args = [
            "add",
            "vessel",
            "--global",
            *(["--url", url] if url else ["--", local]),
        ]
    else:
        args = (
            ["add", "--type", "http", "vessel", url]
            if url
            else ["add", "vessel", "--", local]
        )
    with tempfile.TemporaryDirectory() as tmp:
        env = {
            "HOME": tmp,
            "PATH": os.environ["PATH"],
            "XDG_CONFIG_HOME": tmp + "/.config",
        }
        subprocess.run(
            [os.path.abspath(tool), "mcp", *args],
            cwd=tmp,
            env=env,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=20,
            check=True,
        )
        path, keys = AGENTS[agent]
        generated = Path(tmp) / (
            path.relative_to(HOME)
            if agent != "opencode"
            else ".config/opencode/opencode.json"
        )
        obj = json.loads(generated.read_bytes(), object_pairs_hook=unique)
        for key in (*keys, "vessel"):
            if not isinstance(obj, dict) or key not in obj:
                raise ValueError
            obj = obj[key]
        if obj != desired:
            raise ValueError


def option(name, default):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default


def entry(agent, url):
    executable = str(Path(__file__).with_name("vessel-mcp"))
    if url:
        if agent == "antigravity-cli":
            return {"serverUrl": url}
        if agent == "opencode":
            return {"type": "remote", "url": url}
        if agent in ("codex", "cursor"):
            return {"url": url}
        return {"type": "http", "url": url}
    if agent == "opencode":
        return {"type": "local", "command": [executable]}
    if agent == "codex":
        return {"command": executable, "env_vars": ["VESSEL_MCP_API_KEY"]}
    if agent in ("antigravity-cli", "cursor"):
        return {"command": executable, "args": []}
    return {"type": "stdio", "command": executable, "args": []}


def unique(pairs):
    result = dict(pairs)
    if len(pairs) != len(result):
        raise ValueError
    return result


def merge(agent, old, desired):
    text = old.decode() if old is not None else ""
    if agent == "codex":
        root = tomllib.loads(text)
    else:
        root = json.loads(text, object_pairs_hook=unique) if old is not None else {}
    servers = root
    for key in AGENTS[agent][1]:
        if not isinstance(servers, dict):
            raise TypeError
        servers = servers.setdefault(key, {})
    if not isinstance(servers, dict):
        raise TypeError
    if "vessel" in servers:
        if servers["vessel"] != desired:
            raise ValueError
        return old
    servers["vessel"] = desired
    if agent == "codex":
        text += "\n[mcp_servers.vessel]\n"
        for key, value in desired.items():
            text += f"{key} = {json.dumps(value, ensure_ascii=False)}\n"
        if tomllib.loads(text) != root:
            raise ValueError
        return text.encode()
    return (
        json.dumps(root, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
    ).encode()


def write(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        try:
            tmp.write(data)
            tmp.flush()
            os.fsync(tmp.fileno())
            os.replace(tmp.name, path)
        finally:
            Path(tmp.name).unlink(missing_ok=True)


def configure(names, url, statuses):
    changes = []
    for agent in names:
        path, _ = AGENTS[agent]
        statuses[agent] = "invalid_config"
        if agent == "opencode" and path.with_suffix(".jsonc").exists():
            raise ValueError
        if not path.is_absolute() or any(p.is_symlink() for p in (path, *path.parents)):
            raise ValueError
        old = path.read_bytes() if path.exists() else None
        new = merge(agent, old, entry(agent, url))
        statuses[agent] = "unchanged" if old == new else "pending"
        if old != new:
            changes.append((agent, path, old, new))
    for agent, *_ in changes:
        statuses[agent] = "adapter_failed"
        stage(agent, entry(agent, url), url)
        statuses[agent] = "pending"
    written = []
    try:
        for agent, path, old, new in changes:
            statuses[agent] = "write_failed"
            path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            if (
                path.read_bytes() if path.exists() else None
            ) != old or path.is_symlink():
                raise ValueError
            if old is not None:
                with tempfile.NamedTemporaryFile(
                    dir=path.parent, prefix=path.name + ".vessel-backup-", delete=False
                ) as backup:
                    backup.write(old)
                    backup.flush()
                    os.fsync(backup.fileno())
            write(path, new)
            written.append((agent, path, old))
            statuses[agent] = "configured"
    except (OSError, TypeError, ValueError):
        for agent, path, old in reversed(written):
            try:
                if old is None:
                    path.unlink()
                else:
                    write(path, old)
                statuses[agent] = "rolled_back"
            except OSError:
                statuses[agent] = "rollback_failed"
        raise


def main():
    agent = option("--agent", None)
    selected = option("--agents", None)
    detected = [
        name
        for name, (path, _) in AGENTS.items()
        if path.is_file() or shutil.which(COMMANDS[name])
    ]
    names = [agent] if agent else selected.split(",") if selected else []
    statuses = dict.fromkeys(names, "skipped")
    mode = option("--mode", "local")
    result = {
        "schemaVersion": "1",
        "adapterVersion": "2",
        "detected": detected,
        "mode": mode if mode in ("hosted", "local") else None,
    }
    try:
        url = None
        if mode == "hosted":
            url = endpoint(os.environ.get("VESSEL_PUBLIC_ORIGIN", ""))
        elif mode != "local":
            raise ValueError
        if not names:
            result.update(
                ok=True, agents=[], nextStep="Select targets with --agents NAME,..."
            )
            print(json.dumps(result))
            return
        if not url:
            mcp = Path(__file__).with_name("vessel-mcp")
            required = [mcp]
            if mcp.with_name("vessel-client.py").exists():
                required.append(mcp.with_suffix(".native"))
            if any(
                not p.is_file() or p.is_symlink() or not os.access(p, os.X_OK)
                for p in required
            ):
                message = "Install the signed executable vessel-mcp before local setup"
                result.update(ok=False, error={"code": "not_found", "message": message})
                print(json.dumps(result))
                return
        configure(names, url, statuses)
        result["nextStep"] = (
            "Sign in through the agent's MCP OAuth flow"
            if url
            else "Launch the agent with VESSEL_MCP_API_KEY in its environment"
        )
    except (OSError, TypeError, ValueError, RecursionError, subprocess.SubprocessError):
        result["error"] = {
            "code": "conflict",
            "message": "Check --mode, HTTPS VESSEL_PUBLIC_ORIGIN, adapter version, config and permissions",
        }
    result["agents"] = [
        {"agent": name, "status": status if status != "pending" else "skipped"}
        for name, status in statuses.items()
    ]
    result["ok"] = "error" not in result
    print(json.dumps(result))


if __name__ == "__main__":
    main()
