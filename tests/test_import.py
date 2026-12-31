"""Moving from version 0.1 (HabitGit), which kept its history in git."""

import os
import subprocess
from datetime import date
from pathlib import Path

import pytest
from typer.testing import CliRunner

from habit_todo_tracker import store
from habit_todo_tracker.cli import app

HABITS = """habits:
- {id: reading, name: Reading, icon: book, colour: teal, schedule: {type: daily}, archived: false}
"""


def _git(root: Path, *args: str, when: str = "2026-12-29T09:00:00+05:30") -> str:
    env = {**os.environ, "GIT_AUTHOR_DATE": when, "GIT_COMMITTER_DATE": when}
    who = ["-c", "user.name=Test", "-c", "user.email=test@example.invalid"]
    return subprocess.run(
        ["git", "-C", str(root), *who, *args], env=env, check=True, capture_output=True, text=True
    ).stdout


@pytest.fixture
def old(tmp_path: Path) -> Path:
    root = tmp_path / "habitgit-data"
    (root / "log/2026").mkdir(parents=True)
    _git(root, "init", "-q")
    steps = [
        ("habits.yaml", "habits: []\n", "habitgit: init", "2026-12-29T09:00:00+05:30"),
        ("habits.yaml", HABITS, "habits: add reading", "2026-12-29T09:01:00+05:30"),
        (
            "log/2026/12.yaml",
            "'2026-12-29':\n  reading: true\n",
            "habit(reading): done 2026-12-29",
            "2026-12-29T09:02:00+05:30",
        ),
        (
            "tasks.yaml",
            "tasks:\n- {id: t1, title: Café, due: '2026-12-30', done_on: null}\n",
            "task: add Café",
            "2026-12-30T10:00:00+05:30",
        ),
    ]
    for name, text, message, when in steps:
        (root / name).write_text(text, encoding="utf-8")
        _git(root, "add", "--", name)
        _git(root, "commit", "-q", "-m", message, when=when)
    return root


def _snapshot(root: Path) -> dict[str, bytes]:
    return {str(p.relative_to(root)): p.read_bytes() for p in root.rglob("*") if p.is_file()}


def test_old_data_and_history_are_copied_and_the_old_folder_is_untouched(
    old: Path, tmp_path: Path
) -> None:
    before = _snapshot(old)
    new = tmp_path / "new"
    assert store.init_data(new, old) == "imported"
    assert [h.id for h in store.load_habits(new)] == ["reading"]
    assert store.all_done(new) == {"reading": {date(2026, 12, 29)}}
    assert [t.title for t in store.load_tasks(new)] == ["Café"]
    entries = store.history(new)
    assert [e.subject for e in entries] == [
        "task: add Café",
        "habit(reading): done 2026-12-29",
        "habits: add reading",
        "data: created",
    ]
    assert entries[0].when.isoformat() == "2026-12-30T10:00:00+05:30"
    assert not (new / ".git").exists()
    assert _snapshot(old) == before


def test_import_runs_only_once(old: Path, tmp_path: Path) -> None:
    new = tmp_path / "new"
    store.init_data(new, old)
    store.set_done(new, "reading", date(2026, 12, 29), False, today=date(2026, 12, 30))
    assert store.init_data(new, old) is None
    assert store.all_done(new).get("reading", set()) == set()


def test_ticks_are_still_copied_when_git_is_not_installed(
    old: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("PATH", "")
    new = tmp_path / "new"
    assert store.init_data(new, old) == "imported"
    assert store.all_done(new) == {"reading": {date(2026, 12, 29)}}
    assert store.history(new) == []


def test_a_stopped_import_starts_again(
    old: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    new = tmp_path / "new"
    real = store._write

    def stop_at_tasks(path: Path, text: str) -> None:
        if path.name == store.TASKS_FILE:
            raise OSError("disk full")
        real(path, text)

    monkeypatch.setattr(store, "_write", stop_at_tasks)
    with pytest.raises(OSError, match="disk full"):
        store.init_data(new, old)
    monkeypatch.setattr(store, "_write", real)
    assert store.init_data(new, old) == "imported"
    assert len(store.load_tasks(new)) == 1
    assert len(store.history(new)) == 4


def test_command_line_imports_from_the_old_default_folder(
    old: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("HOME", str(tmp_path))
    monkeypatch.delenv("HABIT_TODO_DATA", raising=False)
    monkeypatch.delenv("HABITGIT_DATA", raising=False)
    result = CliRunner().invoke(app, ["status"])
    assert result.exit_code == 0
    assert "Copied your HabitGit data" in result.output
    assert "Reading" in result.output
    assert (tmp_path / "habit-todo-data/habits.yaml").exists()


def test_a_custom_folder_never_imports(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    monkeypatch.setenv("HABIT_TODO_DATA", str(tmp_path))
    assert store.old_data_dir() is None
