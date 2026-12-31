"""The Mac app: a small app bundle that opens the dashboard in its own window."""

from __future__ import annotations

import os
import plistlib
import re
import shlex
import shutil
import socket
import subprocess
import sys
import threading
from pathlib import Path

import uvicorn

from habit_todo_tracker import __version__, store
from habit_todo_tracker.server import PORT, create_app

APP_NAME = "Habit & Todo Tracker"
BUNDLE_ID = "io.github.yatin03.habit-todo-tracker"
ICON = Path(__file__).parent / "icon.icns"


def install(folder: Path) -> Path:
    """Create (or replace) the app in `folder`. It runs the Python this command runs on."""
    app = folder / f"{APP_NAME}.app"
    contents = app / "Contents"
    if app.exists():
        plist = contents / "Info.plist"
        # Only ever replace an app this command made.
        found = plistlib.loads(plist.read_bytes()) if plist.exists() else {}
        if found.get("CFBundleIdentifier") != BUNDLE_ID:
            raise store.StoreError(f"{app} exists and is a different app; move it first")
        shutil.rmtree(app)
    (contents / "MacOS").mkdir(parents=True)
    (contents / "Resources").mkdir()
    shutil.copyfile(ICON, contents / "Resources" / "icon.icns")
    launcher = contents / "MacOS" / "launch"
    # Apps opened from Finder do not see Terminal settings, so keep the ones in use now.
    # (Not with LSEnvironment: macOS refuses to open an unsigned app that has it.)
    settings = "".join(
        f"export {name}={shlex.quote(value)}\n"
        for name in (store.DATA_ENV, "HABITGIT_DATA", "HABIT_TODO_PORT")
        if (value := os.environ.get(name))
    )
    # Homebrew deletes the versioned folder on upgrade; its `opt` link always has the current one.
    python = re.sub(r"/Cellar/([^/]+)/[^/]+/", r"/opt/\1/", sys.executable)
    launcher.write_text(
        f"#!/bin/sh\n{settings}"
        f"exec {shlex.quote(python)} -m habit_todo_tracker.mac"
        ' > "$HOME/Library/Logs/habit-todo-tracker.log" 2>&1\n'
    )
    launcher.chmod(0o755)
    info = {
        "CFBundleName": APP_NAME,
        "CFBundleDisplayName": APP_NAME,
        "CFBundleIdentifier": BUNDLE_ID,
        "CFBundleExecutable": "launch",
        "CFBundleIconFile": "icon",
        "CFBundlePackageType": "APPL",
        "CFBundleShortVersionString": __version__,
        "CFBundleVersion": __version__,
        "NSHighResolutionCapable": True,
        # The launcher is a script. Without this, Apple silicon Macs may ask to install Rosetta.
        "LSArchitecturePriority": ["arm64", "x86_64"],
    }
    (contents / "Info.plist").write_bytes(plistlib.dumps(info))
    # Ask Spotlight to index it now. If that fails, macOS finds it by itself later.
    subprocess.run(["/usr/bin/mdimport", str(app)], check=False, capture_output=True)
    return app


def listen() -> socket.socket:
    """A socket on the usual port, or on any free one if `habit-todo` is already running."""
    sock = socket.socket()
    # Reopening the app right after closing it should get the same port.
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try:
        sock.bind(("127.0.0.1", PORT))
    except OSError:
        sock.bind(("127.0.0.1", 0))
    return sock


def main() -> None:
    """Serve the dashboard from this process and show it in a window until it is closed."""
    import webview
    from Foundation import NSBundle

    # The process is Python, so name it for the menu bar.
    NSBundle.mainBundle().infoDictionary()["CFBundleName"] = APP_NAME

    root = store.data_dir()
    store.init_data(root, store.old_data_dir())
    sock = listen()
    port = sock.getsockname()[1]
    server = uvicorn.Server(uvicorn.Config(create_app(root, port=port), log_level="warning"))
    thread = threading.Thread(target=server.run, kwargs={"sockets": [sock]}, daemon=True)
    thread.start()
    webview.create_window(
        APP_NAME, f"http://127.0.0.1:{port}/", width=1120, height=820, min_size=(380, 500)
    )
    support = Path.home() / "Library/Application Support" / BUNDLE_ID
    webview.start(private_mode=False, storage_path=str(support), icon=str(ICON))
    server.should_exit = True
    thread.join(timeout=5)


if __name__ == "__main__":
    main()
