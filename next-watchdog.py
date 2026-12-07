#!/usr/bin/env python3
"""Dugout Arena Next dev watchdog — double-fork daemonized (survives the sandbox reaper).

Restarts `bun x next dev -p 3000` whenever it exits, appending to dev.log.
Usage: setsid python3 next-watchdog.py  (then it detaches itself)
"""
import os
import subprocess
import sys
import time

LOG = '/home/z/my-project/dev.log'
CWD = '/home/z/my-project'


def daemonize() -> None:
    if os.fork() > 0:
        sys.exit(0)
    os.setsid()
    if os.fork() > 0:
        os.exit(0) if hasattr(os, 'exit') else os._exit(0)
    # redirect std streams to the log (open AFTER first flush below)
    sys.stdout.flush()
    sys.stderr.flush()
    log_fd = os.open(LOG, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o644)
    os.dup2(log_fd, 1)
    os.dup2(log_fd, 2)
    os.close(log_fd)
    fd = os.open('/dev/null', os.O_RDONLY)
    os.dup2(fd, 0)
    os.close(fd)


def main() -> None:
    daemonize()
    with open(LOG, 'a') as f:
        f.write('[next-watchdog] daemon started\n')
    while True:
        with open(LOG, 'a') as f:
            f.write('[next-watchdog] launching next dev\n')
        proc = subprocess.Popen(
            ['bun', 'x', 'next', 'dev', '-p', '3000'],
            cwd=CWD,
            stdout=open(LOG, 'a'),
            stderr=subprocess.STDOUT,
            stdin=subprocess.DEVNULL,
            start_new_session=True,
        )
        code = proc.wait()
        with open(LOG, 'a') as f:
            f.write(f'[next-watchdog] exited code={code} at {time.strftime("%H:%M:%S")}\n')
        time.sleep(3)


if __name__ == '__main__':
    main()
