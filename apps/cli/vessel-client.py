"""Signed user launchers hold the same idle lock for CLI and MCP lifetimes."""

import fcntl
import json
import os
import subprocess
import sys
from pathlib import Path


def launch():
    root = Path(__file__).resolve().parent
    name = sys.argv[1]
    if name not in ("vessel", "vessel-mcp"):
        raise ValueError
    args = sys.argv[2:]
    os.environ["VESSEL_INSTALL_DIR"] = str(root)
    manual = name == "vessel" and args[:1] == ["update"]
    if not manual:
        fd = os.open(root / ".vessel-idle", os.O_RDONLY | os.O_NOFOLLOW)
        fcntl.flock(fd, fcntl.LOCK_SH)
        os.set_inheritable(fd, True)
    settings = Path.home() / ".config/vessel/client.json"
    config = json.loads(settings.read_text()) if settings.exists() else {}
    if not isinstance(config, dict) or not isinstance(
        config.get("autoUpdate", True), bool
    ):
        raise TypeError
    for key in ("version", "channel"):
        if key in config:
            os.environ.setdefault("VESSEL_" + key.upper(), config[key])
    auto = os.getenv(
        "VESSEL_AUTO_UPDATE", "1" if config.get("autoUpdate", True) else "0"
    )
    if not manual and auto == "1":
        # The updater waits for exclusive access. Other commands can still use this release.
        keys = (
            "HOME",
            "PATH",
            "VESSEL_INSTALL_DIR",
            "VESSEL_RELEASE_KEY",
            "VESSEL_RELEASE_BASE",
            "VESSEL_VERSION",
            "VESSEL_CHANNEL",
            "TMPDIR",
        )
        pending = os.open(
            root / ".vessel-check", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600
        )
        try:
            fcntl.flock(pending, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            os.close(pending)
        else:
            subprocess.Popen(
                ["/bin/bash", root / "vessel-update", "--background"],
                env={k: os.environ[k] for k in keys if k in os.environ},
                pass_fds=(pending,),
                close_fds=True,
                start_new_session=True,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
    os.execv(root / (name + ".native"), [name, *args])


if __name__ == "__main__":
    try:
        launch()
    except (ValueError, OSError, TypeError):
        if sys.argv[1:2] == ["vessel"]:
            print(
                json.dumps(
                    {
                        "schemaVersion": "1",
                        "ok": False,
                        "error": {
                            "code": "temporarily_unavailable",
                            "message": "Check the signed install and client.json",
                        },
                    }
                )
            )
        sys.exit(6)
