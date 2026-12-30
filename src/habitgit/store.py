"""Files are the source of truth; git is the history.

Every write takes a lock, updates one month file, and commits only that file.
"""

from __future__ import annotations

import fcntl
import os
import subprocess
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import date
from pathlib import Path
from typing import Any

import yaml

DATA_ENV = "HABITGIT_DATA"


class StoreError(Exception):
    """A user-facing problem: unknown habit, git failure, and so on."""


def data_dir() -> Path:
    env = os.environ.get(DATA_ENV)
    return Path(env).expanduser() if env else Path.home() / "habitgit-data"


def _git(root: Path, *args: str) -> str:
    result = subprocess.run(
        ["git", "-C", str(root), *args], capture_output=True, text=True, check=False
    )
    if result.returncode != 0:
        raise StoreError(f"git {' '.join(args)} failed: {result.stderr.strip()}")
    return result.stdout


def init_repo(root: Path) -> None:
    """Create the data repo if missing. Never adds a remote."""
    root.mkdir(parents=True, exist_ok=True)
    if not (root / ".git").exists():
        _git(root, "init", "-q")
    habits = root / "habits.yaml"
    if not habits.exists():
        habits.write_text(yaml.safe_dump({"habits": []}, sort_keys=False))
        _git(root, "add", "--", "habits.yaml")
        _git(root, "commit", "-q", "-m", "habitgit: init", "--", "habits.yaml")


def habit_ids(root: Path) -> list[str]:
    data = yaml.safe_load((root / "habits.yaml").read_text()) or {}
    return [h["id"] for h in data.get("habits", [])]


def month_file(root: Path, day: date) -> Path:
    return root / "log" / f"{day.year:04d}" / f"{day.month:02d}.yaml"


def _read_month(path: Path) -> dict[str, dict[str, bool]]:
    if not path.exists():
        return {}
    return yaml.safe_load(path.read_text()) or {}


@contextmanager
def _locked(root: Path) -> Iterator[None]:
    """One writer at a time, across the CLI and the dashboard server."""
    with open(root / ".git" / "habitgit.lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(lock, fcntl.LOCK_UN)


def set_done(root: Path, habit_id: str, day: date, done: bool) -> bool:
    """Make `habit_id` done/not done on `day`. Returns False if nothing changed.

    A change is exactly one commit that touches only that month's file.
    """
    if habit_id not in habit_ids(root):
        raise StoreError(f"unknown habit: {habit_id}")
    key = day.isoformat()
    with _locked(root):
        path = month_file(root, day)
        data = _read_month(path)
        if data.get(key, {}).get(habit_id, False) == done:
            return False
        if done:
            data.setdefault(key, {})[habit_id] = True
        else:
            data[key].pop(habit_id, None)
            if not data[key]:
                del data[key]
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(yaml.safe_dump(data, sort_keys=True))
        rel = path.relative_to(root).as_posix()
        verb = "done" if done else "undo"
        _git(root, "add", "--", rel)
        _git(root, "commit", "-q", "-m", f"habit({habit_id}): {verb} {key}", "--only", "--", rel)
    return True


def done_days(root: Path, habit_id: str, year: int) -> set[date]:
    found: set[date] = set()
    for month in range(1, 13):
        data = _read_month(root / "log" / f"{year:04d}" / f"{month:02d}.yaml")
        for key, habits in data.items():
            if habits.get(habit_id):
                found.add(date.fromisoformat(str(key)))
    return found


def load_habits(root: Path) -> list[dict[str, Any]]:
    data = yaml.safe_load((root / "habits.yaml").read_text()) or {}
    return list(data.get("habits", []))
