from datetime import date
from pathlib import Path

import pytest
from typer.testing import CliRunner

from habit_todo_tracker import store
from habit_todo_tracker.cli import app

runner = CliRunner()


@pytest.fixture
def env(root: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setenv("HABIT_TODO_DATA", str(root))
    return root


def test_tick_undo_and_status(env: Path) -> None:
    r = runner.invoke(app, ["tick", "reading", "--date", "2026-12-29"])
    assert r.exit_code == 0 and "reading done 2026-12-29" in r.output
    r = runner.invoke(app, ["tick", "reading", "--date", "2026-12-29"])
    assert "already done" in r.output
    r = runner.invoke(app, ["undo", "reading", "--date", "2026-12-29"])
    assert r.exit_code == 0 and "reading undone 2026-12-29" in r.output
    r = runner.invoke(app, ["status"])
    assert r.exit_code == 0 and "Reading" in r.output


def test_unknown_habit_exits_1_with_a_message(env: Path) -> None:
    r = runner.invoke(app, ["tick", "nope"])
    assert r.exit_code == 1
    assert "unknown habit" in r.output


def test_future_date_exits_1(env: Path) -> None:
    r = runner.invoke(app, ["tick", "reading", "--date", "2999-01-01"])
    assert r.exit_code == 1
    assert "future" in r.output


def test_bad_date_format_exits_1(env: Path) -> None:
    r = runner.invoke(app, ["tick", "reading", "--date", "yesterday"])
    assert r.exit_code == 1


def test_tick_without_date_uses_the_local_day(env: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    import habit_todo_tracker.cli as cli

    monkeypatch.setattr(cli, "local_today", lambda: date(2026, 12, 30))
    r = runner.invoke(app, ["tick", "reading"])
    assert r.exit_code == 0 and "2026-12-30" in r.output
    assert store.done_days(env, "reading", 2026) == {date(2026, 12, 30)}
