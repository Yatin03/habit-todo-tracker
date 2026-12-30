from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from threading import Thread

import pytest
import yaml

from habitgit import store
from tests.conftest import commit_count

DAY = date(2026, 12, 30)


def _last_msg(root: Path) -> str:
    return store._git(root, "log", "-1", "--format=%s").strip()


def _files_in_last_commit(root: Path) -> list[str]:
    out = store._git(root, "show", "--name-only", "--format=", "HEAD")
    return [line for line in out.splitlines() if line]


def test_tick_makes_exactly_one_commit_on_the_month_file(root: Path) -> None:
    before = commit_count(root)
    assert store.set_done(root, "reading", DAY, True) is True
    assert commit_count(root) == before + 1
    assert _last_msg(root) == "habit(reading): done 2026-12-30"
    assert _files_in_last_commit(root) == ["log/2026/12.yaml"]


def test_ticking_twice_does_nothing(root: Path) -> None:
    store.set_done(root, "reading", DAY, True)
    before = commit_count(root)
    assert store.set_done(root, "reading", DAY, True) is False
    assert commit_count(root) == before


def test_undo_is_a_new_commit_and_keeps_history(root: Path) -> None:
    store.set_done(root, "reading", DAY, True)
    before = commit_count(root)
    assert store.set_done(root, "reading", DAY, False) is True
    assert commit_count(root) == before + 1
    assert _last_msg(root) == "habit(reading): undo 2026-12-30"
    assert store.done_days(root, "reading", 2026) == set()
    # The earlier tick is still in git history.
    assert "habit(reading): done 2026-12-30" in store._git(root, "log", "--format=%s")


def test_undo_on_untick_day_does_nothing(root: Path) -> None:
    before = commit_count(root)
    assert store.set_done(root, "reading", DAY, False) is False
    assert commit_count(root) == before


def test_backdated_tick_records_chosen_day_with_real_commit_time(root: Path) -> None:
    past = date(2026, 2, 28)
    store.set_done(root, "reading", past, True)
    data = yaml.safe_load((root / "log/2026/02.yaml").read_text())
    assert data == {"2026-02-28": {"reading": True}}
    commit_time = datetime.fromtimestamp(
        int(store._git(root, "log", "-1", "--format=%ct").strip()), tz=UTC
    )
    assert abs(datetime.now(UTC) - commit_time) < timedelta(minutes=5)


def test_leap_day_is_a_valid_key(root: Path) -> None:
    store.set_done(root, "reading", date(2028, 2, 29), True)
    assert store.done_days(root, "reading", 2028) == {date(2028, 2, 29)}


def test_unrelated_staged_change_is_left_alone(root: Path) -> None:
    (root / "notes.txt").write_text("my own work\n")
    store._git(root, "add", "--", "notes.txt")
    store.set_done(root, "reading", DAY, True)
    assert _files_in_last_commit(root) == ["log/2026/12.yaml"]
    staged = store._git(root, "diff", "--cached", "--name-only").strip()
    assert staged == "notes.txt"


def test_unknown_habit_is_refused_without_commit(root: Path) -> None:
    before = commit_count(root)
    with pytest.raises(store.StoreError, match="unknown habit"):
        store.set_done(root, "nope", DAY, True)
    assert commit_count(root) == before


def test_simultaneous_ticks_on_same_month_file_are_all_kept(root: Path) -> None:
    (root / "habits.yaml").write_text(
        yaml.safe_dump(
            {"habits": [{"id": f"h{i}", "name": f"H{i}"} for i in range(8)]}, sort_keys=False
        )
    )
    store._git(root, "commit", "-q", "-m", "habits", "--only", "--", "habits.yaml")
    threads = [Thread(target=store.set_done, args=(root, f"h{i}", DAY, True)) for i in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    data = yaml.safe_load((root / "log/2026/12.yaml").read_text())
    assert data["2026-12-30"] == {f"h{i}": True for i in range(8)}
    assert commit_count(root) == 1 + 1 + 1 + 8  # init, add reading, habits, eight ticks
