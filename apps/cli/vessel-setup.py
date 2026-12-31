"""User-side MCP config adapters. No credential value is needed to configure OAuth or stdio."""

import json
import os
import shutil
import sys
import tempfile
import tomllib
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
    commands = dict(
        zip(
            AGENTS,
            ("claude", "codex", "opencode", "cursor", "code", "agy"),
            strict=True,
        )
    )
    detected = [
        name
        for name, (path, _) in AGENTS.items()
        if path.is_file() or shutil.which(commands[name])
    ]
    names = [agent] if agent else selected.split(",") if selected else []
    statuses = dict.fromkeys(names, "skipped")
    mode = option("--mode", "local")
    result = {
        "schemaVersion": "1",
        "adapterVersion": "1",
        "detected": detected,
        "mode": mode if mode in ("hosted", "local") else None,
    }
    try:
        url = None
        if mode == "hosted":
            origin = os.environ.get("VESSEL_PUBLIC_ORIGIN", "").rstrip("/")
            parsed = urlsplit(origin)
            if (
                parsed.scheme != "https"
                or not parsed.hostname
                or parsed.username is not None
                or any(c in origin[8:] for c in "/?#\\")
            ):
                raise ValueError
            url = origin + "/mcp"
        elif mode != "local":
            raise ValueError
        if not names:
            print(
                json.dumps(
                    {
                        **result,
                        "ok": True,
                        "agents": [],
                        "nextStep": "Select targets with --agents NAME,...",
                    }
                )
            )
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
                print(
                    json.dumps(
                        {
                            **result,
                            "ok": False,
                            "error": {
                                "code": "not_found",
                                "message": "Install the signed executable vessel-mcp before local setup",
                            },
                        }
                    )
                )
                return
        configure(names, url, statuses)
        result["nextStep"] = (
            "Sign in through the agent's MCP OAuth flow"
            if url
            else "Launch the agent with VESSEL_MCP_API_KEY in its environment"
        )
    except (OSError, TypeError, ValueError, RecursionError):
        result["error"] = {
            "code": "conflict",
            "message": "Check --mode, HTTPS VESSEL_PUBLIC_ORIGIN, config syntax, existing vessel entries and file permissions",
        }
    result["agents"] = [
        {"agent": name, "status": status if status != "pending" else "skipped"}
        for name, status in statuses.items()
    ]
    result["ok"] = "error" not in result
    print(json.dumps(result))


if __name__ == "__main__":
    main()
