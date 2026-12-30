from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from threading import Thread

import pytest
import yaml

from habitgit import store
from habitgit.core import Schedule
from tests.conftest import commit_count

DAY = date(2026, 12, 30)
TODAY = date(2026, 12, 30)


def _last_msg(root: Path) -> str:
    return store._git(root, "log", "-1", "--format=%s").strip()


def _files_in_last_commit(root: Path) -> list[str]:
    out = store._git(root, "show", "--name-only", "--format=", "HEAD")
    return [line for line in out.splitlines() if line]


def _tick(root: Path, day: date = DAY, habit: str = "reading") -> bool:
    return store.set_done(root, habit, day, True, today=TODAY)


# --- ticks -----------------------------------------------------------------------------


def test_tick_makes_exactly_one_commit_on_the_month_file(root: Path) -> None:
    before = commit_count(root)
    assert _tick(root) is True
    assert commit_count(root) == before + 1
    assert _last_msg(root) == "habit(reading): done 2026-12-30"
    assert _files_in_last_commit(root) == ["log/2026/12.yaml"]


def test_ticking_twice_does_nothing(root: Path) -> None:
    _tick(root)
    before = commit_count(root)
    assert _tick(root) is False
    assert commit_count(root) == before


def test_undo_is_a_new_commit_and_keeps_history(root: Path) -> None:
    _tick(root)
    before = commit_count(root)
    assert store.set_done(root, "reading", DAY, False, today=TODAY) is True
    assert commit_count(root) == before + 1
    assert _last_msg(root) == "habit(reading): undo 2026-12-30"
    assert store.done_days(root, "reading", 2026) == set()
    assert "habit(reading): done 2026-12-30" in store._git(root, "log", "--format=%s")


def test_undo_on_an_unticked_day_does_nothing(root: Path) -> None:
    before = commit_count(root)
    assert store.set_done(root, "reading", DAY, False, today=TODAY) is False
    assert commit_count(root) == before


def test_backdated_tick_records_chosen_day_with_real_commit_time(root: Path) -> None:
    store.set_done(root, "reading", date(2026, 2, 28), True, today=TODAY)
    data = yaml.safe_load((root / "log/2026/02.yaml").read_text())
    assert data == {"2026-02-28": {"reading": True}}
    commit_time = datetime.fromtimestamp(
        int(store._git(root, "log", "-1", "--format=%ct").strip()), tz=UTC
    )
    assert abs(datetime.now(UTC) - commit_time) < timedelta(minutes=5)


def test_leap_day_is_a_valid_key(root: Path) -> None:
    store.set_done(root, "reading", date(2028, 2, 29), True, today=date(2028, 3, 1))
    assert store.done_days(root, "reading", 2028) == {date(2028, 2, 29)}


def test_future_day_is_refused_without_commit(root: Path) -> None:
    before = commit_count(root)
    with pytest.raises(store.StoreError, match="future"):
        store.set_done(root, "reading", DAY + timedelta(days=1), True, today=TODAY)
    assert commit_count(root) == before


def test_unrelated_staged_change_is_left_alone(root: Path) -> None:
    (root / "notes.txt").write_text("my own work\n")
    store._git(root, "add", "--", "notes.txt")
    _tick(root)
    assert _files_in_last_commit(root) == ["log/2026/12.yaml"]
    assert store._git(root, "diff", "--cached", "--name-only").strip() == "notes.txt"


def test_unknown_habit_is_refused_without_commit(root: Path) -> None:
    before = commit_count(root)
    with pytest.raises(store.StoreError, match="unknown habit"):
        _tick(root, habit="nope")
    assert commit_count(root) == before


def test_simultaneous_ticks_on_same_month_file_are_all_kept(root: Path) -> None:
    for i in range(8):
        store.add_habit(root, f"H{i}", "book", "teal", Schedule("daily"))
    before = commit_count(root)
    threads = [Thread(target=_tick, args=(root, DAY, f"h{i}")) for i in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    data = yaml.safe_load((root / "log/2026/12.yaml").read_text())
    assert data["2026-12-30"] == {f"h{i}": True for i in range(8)}
    assert commit_count(root) == before + 8


def test_done_days_and_all_done_read_every_month(root: Path) -> None:
    for day in (date(2026, 1, 5), date(2026, 12, 30), date(2027, 1, 1)):
        store.set_done(root, "reading", day, True, today=date(2027, 1, 1))
    assert store.done_days(root, "reading", 2026) == {date(2026, 1, 5), date(2026, 12, 30)}
    assert store.all_done(root)["reading"] == {
        date(2026, 1, 5),
        date(2026, 12, 30),
        date(2027, 1, 1),
    }


# --- habit management ------------------------------------------------------------------


def test_add_habit_creates_a_slug_id_and_a_commit(root: Path) -> None:
    before = commit_count(root)
    habit = store.add_habit(root, "Drink water!", "droplet", "sky", Schedule("daily"))
    assert habit.id == "drink-water"
    assert commit_count(root) == before + 1
    assert _last_msg(root) == "habits: add drink-water"
    assert _files_in_last_commit(root) == ["habits.yaml"]


def test_duplicate_names_get_unique_ids(root: Path) -> None:
    habit = store.add_habit(root, "Reading", "book", "teal", Schedule("daily"))
    assert habit.id == "reading-2"


def test_add_habit_refuses_bad_input(root: Path) -> None:
    with pytest.raises(store.StoreError, match="name"):
        store.add_habit(root, "   ", "book", "teal", Schedule("daily"))
    with pytest.raises(store.StoreError, match="icon"):
        store.add_habit(root, "X", "skull", "teal", Schedule("daily"))
    with pytest.raises(store.StoreError, match="colour"):
        store.add_habit(root, "X", "book", "neon", Schedule("daily"))


def test_edit_keeps_the_id_so_history_stays_attached(root: Path) -> None:
    _tick(root)
    store.update_habit(root, "reading", name="Read more")
    habit = store.load_habits(root)[0]
    assert (habit.id, habit.name) == ("reading", "Read more")
    assert _last_msg(root) == "habits: edit reading"
    assert store.done_days(root, "reading", 2026) == {DAY}


def test_archive_keeps_history_and_blocks_new_ticks(root: Path) -> None:
    _tick(root)
    store.update_habit(root, "reading", archived=True)
    assert _last_msg(root) == "habits: archive reading"
    assert store.done_days(root, "reading", 2026) == {DAY}
    with pytest.raises(store.StoreError, match="archived"):
        store.set_done(root, "reading", DAY, False, today=TODAY)


def test_restore_turns_ticking_back_on(root: Path) -> None:
    store.update_habit(root, "reading", archived=True)
    store.update_habit(root, "reading", archived=False)
    assert _last_msg(root) == "habits: restore reading"
    assert _tick(root) is True


def test_reorder_writes_one_commit_and_rejects_partial_lists(root: Path) -> None:
    store.add_habit(root, "Water", "droplet", "sky", Schedule("daily"))
    before = commit_count(root)
    with pytest.raises(store.StoreError, match="every habit"):
        store.reorder_habits(root, ["water"])
    assert commit_count(root) == before
    store.reorder_habits(root, ["water", "reading"])
    assert [h.id for h in store.load_habits(root)] == ["water", "reading"]
    assert _last_msg(root) == "habits: reorder"


def test_unrelated_changes_survive_a_habit_edit(root: Path) -> None:
    (root / "notes.txt").write_text("keep me\n")
    store._git(root, "add", "--", "notes.txt")
    store.update_habit(root, "reading", name="Read")
    assert _files_in_last_commit(root) == ["habits.yaml"]
    assert store._git(root, "diff", "--cached", "--name-only").strip() == "notes.txt"


def test_simultaneous_habit_adds_are_all_kept(root: Path) -> None:
    threads = [
        Thread(target=store.add_habit, args=(root, f"Habit {i}", "book", "teal", Schedule("daily")))
        for i in range(6)
    ]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    ids = {h.id for h in store.load_habits(root)}
    assert {f"habit-{i}" for i in range(6)} <= ids


# --- history ---------------------------------------------------------------------------


def test_history_labels_ticks_undos_and_habit_edits(root: Path) -> None:
    _tick(root)
    store.set_done(root, "reading", DAY, False, today=TODAY)
    store.update_habit(root, "reading", name="Read")
    entries = store.history(root)
    newest = entries[0]
    assert (newest.habit_id, newest.verb, newest.day) is not None
    assert newest.habit_id is None  # habit edit, not a tick
    undo = entries[1]
    assert (undo.habit_id, undo.verb, undo.day) == ("reading", "undo", DAY)
    assert entries[2].verb == "done"
    assert entries[-1].subject == "habitgit: init"
    assert entries[0].when.tzinfo is not None


# --- to-dos ----------------------------------------------------------------------------


def test_add_and_complete_a_todo_are_commits_on_tasks_yaml(root: Path) -> None:
    before = commit_count(root)
    task = store.add_task(root, "  Call   the bank ", date(2026, 12, 30))
    assert task.title == "Call the bank"
    assert _last_msg(root) == "task: add Call the bank"
    assert _files_in_last_commit(root) == ["tasks.yaml"]
    assert store.set_task_done(root, task.id, True, date(2026, 12, 30)) is True
    assert store.set_task_done(root, task.id, True, date(2026, 12, 30)) is False
    assert commit_count(root) == before + 2


def test_reopening_a_todo_clears_its_done_day(root: Path) -> None:
    task = store.add_task(root, "Pay rent", date(2026, 12, 1))
    store.set_task_done(root, task.id, True, date(2026, 12, 3))
    assert store.load_tasks(root)[0].done_on == date(2026, 12, 3)
    store.set_task_done(root, task.id, False, date(2026, 12, 4))
    assert store.load_tasks(root)[0].done_on is None
    assert _last_msg(root) == "task: reopen Pay rent"


def test_empty_title_and_unknown_todo_are_refused(root: Path) -> None:
    with pytest.raises(store.StoreError, match="title"):
        store.add_task(root, "   ", date(2026, 12, 30))
    with pytest.raises(store.StoreError, match="unknown"):
        store.set_task_done(root, "nope", True, date(2026, 12, 30))


def test_missing_data_folder_reads_as_empty(tmp_path: Path) -> None:
    empty = tmp_path / "not-set-up"
    assert store.load_habits(empty) == []
    assert store.load_tasks(empty) == []
    assert store.history(empty) == []
    assert store.all_done(empty) == {}
