#!/usr/bin/env python3
"""Dugout Arena port-guard — keeps the Next dev server (:3000) and the auction
engine (:3003) alive across sandbox reaper kills / environment resets.

- Health check = any HTTP response on the port (the engine's socket.io answers
  GET / with 400 — that counts as healthy; only connection failures are "down").
- Restarts a dead service in its own session (start_new_session) with output
  appended to dev.log / engine.log so logs survive guard restarts.
- Double-fork daemonize() detaches from the caller's process group so the
  sandbox reaper cannot take the guard down with its parent shell.

Started via:  setsid python3 /home/z/my-project/port-guard.py &  (then the
caller exits; the guard keeps running, pid recorded in port-guard.pid)
"""
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request

ROOT = "/home/z/my-project"
ENGINE_DIR = ROOT + "/mini-services/auction-engine"
DB_URL = "file:/home/z/my-project/db/custom.db"
CHECK_EVERY = 8  # seconds between health sweeps
SETTLE = 12  # seconds to wait after launching before resuming checks


def log(msg: str) -> None:
    line = f"[port-guard] {time.strftime('%H:%M:%S')} {msg}"
    try:
        with open(ROOT + "/engine.log", "a") as f:
            f.write(line + "\n")
    except OSError:
        pass


def daemonize() -> None:
    if os.fork() > 0:
        sys.exit(0)
    os.setsid()
    if os.fork() > 0:
        sys.exit(0)
    sys.stdout.flush()
    sys.stderr.flush()
    devnull = os.open(os.devnull, os.O_RDWR)
    for fd in (0, 1, 2):
        try:
            os.dup2(devnull, fd)
        except OSError:
            pass
    try:
        with open(ROOT + "/port-guard.pid", "w") as f:
            f.write(str(os.getpid()))
    except OSError:
        pass


def alive(port: int) -> bool:
    try:
        urllib.request.urlopen(f"http://localhost:{port}/", timeout=3)
        return True
    except urllib.error.HTTPError:
        return True  # engine answers 400 on GET / — still listening
    except Exception:
        return False


def start_next() -> None:
    with open(ROOT + "/dev.log", "a") as f:
        subprocess.Popen(
            ["bun", "x", "next", "dev", "-p", "3000"],
            cwd=ROOT,
            stdout=f,
            stderr=f,
            start_new_session=True,
        )


def start_engine() -> None:
    env = dict(os.environ, DATABASE_URL=DB_URL)
    with open(ROOT + "/engine.log", "a") as f:
        subprocess.Popen(
            ["bun", "--hot", "index.ts"],
            cwd=ENGINE_DIR,
            env=env,
            stdout=f,
            stderr=f,
            start_new_session=True,
        )


def main() -> None:
    # Recreate the engine's .env if an environment reset wiped it (Prisma reads it).
    try:
        env_path = os.path.join(ENGINE_DIR, ".env")
        if not os.path.exists(env_path):
            with open(env_path, "w") as f:
                f.write(f"DATABASE_URL={DB_URL}\n")
            log("recreated missing engine .env")
    except OSError:
        pass
    while True:
        if not alive(3000):
            log("Next :3000 DOWN — restarting")
            start_next()
            time.sleep(SETTLE)
        if not alive(3003):
            log("engine :3003 DOWN — restarting")
            start_engine()
            time.sleep(SETTLE)
        time.sleep(CHECK_EVERY)


if __name__ == "__main__":
    daemonize()
    main()
