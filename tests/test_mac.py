import os
import plistlib
import socket
import sys
from pathlib import Path

import pytest
from typer.testing import CliRunner

from habit_todo_tracker import mac, store
from habit_todo_tracker.cli import app


def test_install_builds_an_app_that_starts_this_python(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("HABIT_TODO_DATA", "/some/my folder")
    monkeypatch.delenv("HABIT_TODO_PORT", raising=False)
    indexed: list[str] = []  # mdimport exists only on a Mac
    monkeypatch.setattr(mac.subprocess, "run", lambda args, **_: indexed.append(args[-1]))
    bundle = mac.install(tmp_path)
    assert indexed == [str(bundle)]
    info = plistlib.loads((bundle / "Contents/Info.plist").read_bytes())
    assert info["CFBundleName"] == "Habit & Todo Tracker"
    assert "LSEnvironment" not in info  # macOS will not open an unsigned app that has it
    launcher = bundle / "Contents/MacOS" / info["CFBundleExecutable"]
    assert os.access(launcher, os.X_OK)
    assert sys.executable in launcher.read_text()
    assert "export HABIT_TODO_DATA='/some/my folder'\n" in launcher.read_text()
    assert "HABIT_TODO_PORT" not in launcher.read_text()
    assert (bundle / "Contents/Resources/icon.icns").stat().st_size > 1000
    assert mac.install(tmp_path) == bundle  # installing again replaces it


def test_an_app_from_homebrew_survives_brew_upgrade(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(mac.subprocess, "run", lambda *_, **__: None)
    python = "/opt/homebrew/Cellar/habit-todo/0.3.1/libexec/bin/python"
    monkeypatch.setattr(sys, "executable", python)
    launcher = mac.install(tmp_path) / "Contents/MacOS/launch"
    assert "exec /opt/homebrew/opt/habit-todo/libexec/bin/python -m" in launcher.read_text()


def test_install_never_replaces_someone_elses_app(tmp_path: Path) -> None:
    other = tmp_path / "Habit & Todo Tracker.app" / "Contents"
    other.mkdir(parents=True)
    (other / "Info.plist").write_bytes(plistlib.dumps({"CFBundleIdentifier": "com.other"}))
    with pytest.raises(store.StoreError, match="different app"):
        mac.install(tmp_path)
    assert (other / "Info.plist").exists()


def test_the_app_uses_another_port_when_the_usual_one_is_taken(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    with socket.socket() as taken:
        taken.bind(("127.0.0.1", 0))
        taken.listen()
        port = taken.getsockname()[1]
        monkeypatch.setattr(mac, "PORT", port)
        with mac.listen() as sock:
            assert sock.getsockname()[1] != port


def test_install_app_explains_itself_on_other_systems(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(sys, "platform", "linux")
    result = CliRunner().invoke(app, ["install-app"])
    assert result.exit_code == 1
    assert "Mac only" in result.output
