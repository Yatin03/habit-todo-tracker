from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from threading import Thread

import pytest
import yaml

from habit_todo_tracker import store
from habit_todo_tracker.core import Schedule
from tests.conftest import change_count, last_change

DAY = date(2026, 12, 30)
TODAY = date(2026, 12, 30)


def _files(root: Path) -> dict[str, bytes]:
    return {p.relative_to(root).as_posix(): p.read_bytes() for p in root.rglob("*") if p.is_file()}


def _changed(before: dict[str, bytes], after: dict[str, bytes]) -> set[str]:
    return {name for name in before | after if before.get(name) != after.get(name)}


def _tick(root: Path, day: date = DAY, habit: str = "reading") -> bool:
    return store.set_done(root, habit, day, True, today=TODAY)


# --- ticks -----------------------------------------------------------------------------


def test_tick_changes_only_the_month_file_and_adds_one_log_line(root: Path) -> None:
    (root / "notes.txt").write_text("my own file\n")
    files, before = _files(root), change_count(root)
    assert _tick(root) is True
    assert change_count(root) == before + 1
    assert _changed(files, _files(root)) == {"log/2026/12.yaml", "activity.log"}
    assert last_change(root) == "habit(reading): done 2026-12-30"


def test_ticking_twice_does_nothing(root: Path) -> None:
    _tick(root)
    before = change_count(root)
    assert _tick(root) is False
    assert change_count(root) == before


def test_undo_is_a_new_entry_and_keeps_history(root: Path) -> None:
    _tick(root)
    before = change_count(root)
    assert store.set_done(root, "reading", DAY, False, today=TODAY) is True
    assert change_count(root) == before + 1
    assert last_change(root) == "habit(reading): undo 2026-12-30"
    assert store.done_days(root, "reading", 2026) == set()
    assert "habit(reading): done 2026-12-30" in [e.subject for e in store.history(root)]


def test_undo_on_an_unticked_day_does_nothing(root: Path) -> None:
    before = change_count(root)
    assert store.set_done(root, "reading", DAY, False, today=TODAY) is False
    assert change_count(root) == before


def test_backdated_tick_records_chosen_day_and_the_real_time(root: Path) -> None:
    store.set_done(root, "reading", date(2026, 2, 28), True, today=TODAY)
    data = yaml.safe_load((root / "log/2026/02.yaml").read_text())
    assert data == {"2026-02-28": {"reading": True}}
    assert abs(datetime.now(UTC) - store.history(root)[0].when) < timedelta(minutes=5)


def test_leap_day_is_a_valid_key(root: Path) -> None:
    store.set_done(root, "reading", date(2028, 2, 29), True, today=date(2028, 3, 1))
    assert store.done_days(root, "reading", 2028) == {date(2028, 2, 29)}


def test_future_day_is_refused_without_a_change(root: Path) -> None:
    before = change_count(root)
    with pytest.raises(store.StoreError, match="future"):
        store.set_done(root, "reading", DAY + timedelta(days=1), True, today=TODAY)
    assert change_count(root) == before


def test_a_failed_write_keeps_the_old_file_and_logs_nothing(
    root: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    _tick(root)
    month = (root / "log/2026/12.yaml").read_bytes()
    before = change_count(root)

    def crash(*_: object) -> None:
        raise OSError("disk full")

    monkeypatch.setattr(store.os, "replace", crash)
    with pytest.raises(OSError, match="disk full"):
        store.set_done(root, "reading", DAY - timedelta(days=1), True, today=TODAY)
    assert (root / "log/2026/12.yaml").read_bytes() == month
    assert change_count(root) == before


def test_no_git_is_needed_or_created(root: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("PATH", "")
    assert _tick(root) is True
    assert not (root / ".git").exists()


def test_unknown_habit_is_refused_without_a_change(root: Path) -> None:
    before = change_count(root)
    with pytest.raises(store.StoreError, match="unknown habit"):
        _tick(root, habit="nope")
    assert change_count(root) == before


def test_simultaneous_ticks_on_same_month_file_are_all_kept(root: Path) -> None:
    for i in range(8):
        store.add_habit(root, f"H{i}", "book", "teal", Schedule("daily"))
    before = change_count(root)
    threads = [Thread(target=_tick, args=(root, DAY, f"h{i}")) for i in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    data = yaml.safe_load((root / "log/2026/12.yaml").read_text())
    assert data["2026-12-30"] == {f"h{i}": True for i in range(8)}
    assert change_count(root) == before + 8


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


def test_add_habit_creates_a_slug_id_and_a_log_entry(root: Path) -> None:
    before = change_count(root)
    habit = store.add_habit(root, "Drink water!", "droplet", "sky", Schedule("daily"))
    assert habit.id == "drink-water"
    assert change_count(root) == before + 1
    assert last_change(root) == "habits: add drink-water"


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
    assert last_change(root) == "habits: edit reading"
    assert store.done_days(root, "reading", 2026) == {DAY}


def test_archive_keeps_history_and_blocks_new_ticks(root: Path) -> None:
    _tick(root)
    store.update_habit(root, "reading", archived=True)
    assert last_change(root) == "habits: archive reading"
    assert store.done_days(root, "reading", 2026) == {DAY}
    with pytest.raises(store.StoreError, match="archived"):
        store.set_done(root, "reading", DAY, False, today=TODAY)


def test_restore_turns_ticking_back_on(root: Path) -> None:
    store.update_habit(root, "reading", archived=True)
    store.update_habit(root, "reading", archived=False)
    assert last_change(root) == "habits: restore reading"
    assert _tick(root) is True


def test_reorder_logs_one_entry_and_rejects_partial_lists(root: Path) -> None:
    store.add_habit(root, "Water", "droplet", "sky", Schedule("daily"))
    before = change_count(root)
    with pytest.raises(store.StoreError, match="every habit"):
        store.reorder_habits(root, ["water"])
    assert change_count(root) == before
    store.reorder_habits(root, ["water", "reading"])
    assert [h.id for h in store.load_habits(root)] == ["water", "reading"]
    assert last_change(root) == "habits: reorder"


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
    assert entries[-1].subject == "data: created"
    assert entries[0].when.tzinfo is not None


def test_history_limit_keeps_the_newest_and_skips_bad_lines(root: Path) -> None:
    _tick(root)
    with open(root / store.ACTIVITY_FILE, "a") as log:
        log.write("\n")
    assert [e.subject for e in store.history(root, limit=2)] == ["habit(reading): done 2026-12-30"]


# --- to-dos ----------------------------------------------------------------------------


def test_add_and_complete_a_todo_are_logged(root: Path) -> None:
    before = change_count(root)
    task = store.add_task(root, "  Call   the bank ", date(2026, 12, 30))
    assert task.title == "Call the bank"
    assert last_change(root) == "task: add Call the bank"
    assert store.set_task_done(root, task.id, True, date(2026, 12, 30)) is True
    assert store.set_task_done(root, task.id, True, date(2026, 12, 30)) is False
    assert change_count(root) == before + 2


def test_reopening_a_todo_clears_its_done_day(root: Path) -> None:
    task = store.add_task(root, "Pay rent", date(2026, 12, 1))
    store.set_task_done(root, task.id, True, date(2026, 12, 3))
    assert store.load_tasks(root)[0].done_on == date(2026, 12, 3)
    store.set_task_done(root, task.id, False, date(2026, 12, 4))
    assert store.load_tasks(root)[0].done_on is None
    assert last_change(root) == "task: reopen Pay rent"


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
