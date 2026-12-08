#!/bin/sh
set -eu

cd "$(dirname "$0")"
exec python3 - <<'PY'
import os
import re
import signal
from pathlib import Path

server = Path("playtest_server.py").resolve(strict=True)
stopped = []
for process in Path("/proc").iterdir():
    if not process.name.isdecimal():
        continue
    try:
        if process.stat().st_uid != os.getuid():
            continue
        executable = (process / "exe").resolve(strict=True)
        if not re.fullmatch(r"python(?:\d+(?:\.\d+)?)?", executable.name):
            continue
        argv = (process / "cmdline").read_bytes().split(b"\0")
        script_arg = next((arg for arg in argv[1:] if arg and not arg.startswith(b"-")), b"")
        if not script_arg or Path(os.fsdecode(script_arg)).name != server.name:
            continue
        script = Path(os.fsdecode(script_arg))
        if not script.is_absolute():
            script = (process / "cwd").resolve(strict=True) / script
        if script.resolve(strict=True) != server:
            continue
        pid = int(process.name)
        os.kill(pid, signal.SIGTERM)
        stopped.append(pid)
    except (FileNotFoundError, ProcessLookupError, PermissionError):
        continue

if stopped:
    print("Shutdown requested for game server PID(s): " + ", ".join(map(str, stopped)))
else:
    print("No game server from this directory is running under your account.")
PY
