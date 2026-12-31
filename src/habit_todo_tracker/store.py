"""Plain YAML files hold the data; activity.log is the history.

Every write takes one lock, replaces one file, and adds one line to the log.
Reads never write.
"""

from __future__ import annotations

import fcntl
import os
import re
import secrets
import subprocess
from collections import defaultdict
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from dataclasses import dataclass, replace
from datetime import date, datetime
from pathlib import Path
from typing import Any

import yaml

from habit_todo_tracker.core import (
    COLOURS,
    ICONS,
    Schedule,
    local_today,
)

DATA_ENV = "HABIT_TODO_DATA"
HABITS_FILE = "habits.yaml"
TASKS_FILE = "tasks.yaml"
ACTIVITY_FILE = "activity.log"
HISTORY_RE = re.compile(r"^habit\((?P<id>[^)]+)\): (?P<verb>done|undo) (?P<day>\d{4}-\d{2}-\d{2})$")


class StoreError(Exception):
    """A user-facing problem: unknown habit, archived habit, bad input."""


@dataclass(frozen=True)
class HabitDef:
    id: str
    name: str
    icon: str
    colour: str
    schedule: Schedule
    archived: bool = False


@dataclass(frozen=True)
class HistoryEntry:
    when: datetime
    subject: str
    habit_id: str | None
    verb: str | None
    day: date | None


def data_dir() -> Path:
    env = os.environ.get(DATA_ENV)
    return Path(env).expanduser() if env else Path.home() / "habit-todo-data"


def old_data_dir() -> Path | None:
    """Where version 0.1 (named HabitGit) kept its data. Not used with a custom folder."""
    if os.environ.get(DATA_ENV):
        return None
    return Path(os.environ.get("HABITGIT_DATA") or Path.home() / "habitgit-data").expanduser()


def init_data(root: Path, old: Path | None = None) -> str | None:
    """Create the data folder if missing, copying version 0.1 data from `old` if it exists.

    Returns "created", "imported", or None if the folder was already set up.
    """
    with _locked(root):
        if (root / HABITS_FILE).exists():
            return None
        if old and (old / HABITS_FILE).exists():
            _import_old(old, root)
            return "imported"
        _save(root, HABITS_FILE, {"habits": []}, "data: created")
        return "created"


def _import_old(old: Path, root: Path) -> None:
    """Copy version 0.1 data and its git history. The old folder is only read."""
    try:
        log = subprocess.run(
            ["git", "-C", str(old), "log", "--reverse", "--format=%aI%x09%s"],
            capture_output=True,
            text=True,
            check=True,
        ).stdout
    except (OSError, subprocess.CalledProcessError):
        log = ""  # no git on this machine: the ticks still come across, only the timeline is lost
    _write(root / ACTIVITY_FILE, log.replace("\thabitgit: init\n", "\tdata: created\n"))
    for path in [*(old / "log").glob("*/*.yaml"), old / TASKS_FILE, old / HABITS_FILE]:
        # habits.yaml goes last: it marks the import as finished, so a stopped one runs again.
        if path.exists():
            _write(root / path.relative_to(old), path.read_text(encoding="utf-8"))


@contextmanager
def _locked(root: Path) -> Iterator[None]:
    """One writer at a time, across the command line and the dashboard. Not reentrant."""
    root.mkdir(parents=True, exist_ok=True)
    with open(root / ".lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(lock, fcntl.LOCK_UN)


def _write(path: Path, text: str) -> None:
    """Replace a file in one step, so a crash never leaves it half written."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(path.name + ".tmp")
    temp.write_text(text, encoding="utf-8")
    os.replace(temp, path)


def _save(root: Path, name: str, data: dict[str, Any], message: str) -> None:
    """Write one data file, then add one line to the activity log. Call under the lock."""
    _write(root / name, yaml.safe_dump(data, sort_keys=False, allow_unicode=True))
    when = datetime.now().astimezone().isoformat(timespec="seconds")
    with open(root / ACTIVITY_FILE, "a", encoding="utf-8") as log:
        log.write(f"{when}\t{message}\n")


# --- habits.yaml -----------------------------------------------------------------------


def _parse_habits(root: Path) -> list[HabitDef]:
    path = root / HABITS_FILE
    if not path.exists():  # no data folder yet: show an empty list, never crash
        return []
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    habits: list[HabitDef] = []
    for item in data.get("habits", []):
        habits.append(
            HabitDef(
                id=str(item["id"]),
                name=str(item["name"]),
                icon=str(item.get("icon", "book")),
                colour=str(item.get("colour", "teal")),
                schedule=Schedule.from_dict(item["schedule"]),
                archived=bool(item.get("archived", False)),
            )
        )
    return habits


def load_habits(root: Path) -> list[HabitDef]:
    """All habits in display order, archived ones included."""
    return _parse_habits(root)


def habit_ids(root: Path) -> list[str]:
    return [h.id for h in load_habits(root)]


def _write_habits(root: Path, habits: list[HabitDef], message: str) -> None:
    items = [
        {
            "id": h.id,
            "name": h.name,
            "icon": h.icon,
            "colour": h.colour,
            "schedule": h.schedule.to_dict(),
            "archived": h.archived,
        }
        for h in habits
    ]
    _save(root, HABITS_FILE, {"habits": items}, message)


def _mutate_habits(
    root: Path, change: Callable[[list[HabitDef]], tuple[list[HabitDef], str, Any]]
) -> Any:
    """Load, change and save habits.yaml under the lock. Returns the change's result."""
    with _locked(root):
        habits = _parse_habits(root)
        new, message, result = change(habits)
        _write_habits(root, new, message)
    return result


def _check_style(icon: str, colour: str) -> None:
    if icon not in ICONS:
        raise StoreError(f"unknown icon: {icon}")
    if colour not in COLOURS:
        raise StoreError(f"unknown colour: {colour}")


def _slug(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return slug or "habit"


def _find(habits: list[HabitDef], habit_id: str) -> int:
    for i, h in enumerate(habits):
        if h.id == habit_id:
            return i
    raise StoreError(f"unknown habit: {habit_id}")


def add_habit(root: Path, name: str, icon: str, colour: str, schedule: Schedule) -> HabitDef:
    name = name.strip()
    if not name:
        raise StoreError("name is required")
    _check_style(icon, colour)

    def change(habits: list[HabitDef]) -> tuple[list[HabitDef], str, HabitDef]:
        taken = {h.id for h in habits}
        base = _slug(name)
        habit_id, n = base, 2
        while habit_id in taken:
            habit_id, n = f"{base}-{n}", n + 1
        habit = HabitDef(habit_id, name, icon, colour, schedule)
        return [*habits, habit], f"habits: add {habit_id}", habit

    return _mutate_habits(root, change)  # type: ignore[no-any-return]


def update_habit(
    root: Path,
    habit_id: str,
    *,
    name: str | None = None,
    icon: str | None = None,
    colour: str | None = None,
    schedule: Schedule | None = None,
    archived: bool | None = None,
) -> HabitDef:
    if name is not None and not name.strip():
        raise StoreError("name is required")

    def change(habits: list[HabitDef]) -> tuple[list[HabitDef], str, HabitDef]:
        i = _find(habits, habit_id)
        old = habits[i]
        new_icon = icon or old.icon
        new_colour = colour or old.colour
        _check_style(new_icon, new_colour)
        new = HabitDef(
            id=old.id,  # ids never change, so history stays attached
            name=name.strip() if name is not None else old.name,
            icon=new_icon,
            colour=new_colour,
            schedule=schedule or old.schedule,
            archived=old.archived if archived is None else archived,
        )
        if archived is not None and archived != old.archived:
            verb = "archive" if archived else "restore"
        else:
            verb = "edit"
        habits = [*habits[:i], new, *habits[i + 1 :]]
        return habits, f"habits: {verb} {habit_id}", new

    return _mutate_habits(root, change)  # type: ignore[no-any-return]


def reorder_habits(root: Path, ids: list[str]) -> None:
    def change(habits: list[HabitDef]) -> tuple[list[HabitDef], str, None]:
        by_id = {h.id: h for h in habits}
        if sorted(ids) != sorted(by_id):
            raise StoreError("order must list every habit exactly once")
        return [by_id[i] for i in ids], "habits: reorder", None

    _mutate_habits(root, change)


# --- ticks -----------------------------------------------------------------------------


def _month_file(root: Path, day: date) -> Path:
    return root / "log" / f"{day.year:04d}" / f"{day.month:02d}.yaml"


def _read_month(path: Path) -> dict[str, dict[str, bool]]:
    if not path.exists():
        return {}
    return yaml.safe_load(path.read_text(encoding="utf-8")) or {}


def set_done(root: Path, habit_id: str, day: date, done: bool, today: date | None = None) -> bool:
    """Make `habit_id` done or not done on `day`. Returns False if nothing changed.

    A change rewrites only that month's file and adds one line to the activity log.
    """
    today = today or local_today()
    if day > today:
        raise StoreError("can't tick a future day")
    with _locked(root):
        habits = _parse_habits(root)
        habit = habits[_find(habits, habit_id)]
        if habit.archived:
            raise StoreError(f"{habit.name} is archived; restore it to change ticks")
        ends = habit.schedule.ends
        if ends and day > ends:
            raise StoreError(
                f"{habit.name} ended on {ends.isoformat()}; it can't change after that"
            )
        key = day.isoformat()
        path = _month_file(root, day)
        data = _read_month(path)
        if data.get(key, {}).get(habit_id, False) == done:
            return False
        if done:
            data.setdefault(key, {})[habit_id] = True
        else:
            data[key].pop(habit_id, None)
            if not data[key]:
                del data[key]
        verb = "done" if done else "undo"
        name = path.relative_to(root).as_posix()
        _save(root, name, dict(sorted(data.items())), f"habit({habit_id}): {verb} {key}")
    return True


def all_done(root: Path) -> dict[str, set[date]]:
    found: dict[str, set[date]] = defaultdict(set)
    for path in sorted((root / "log").glob("*/*.yaml")):
        for key, habits in _read_month(path).items():
            for habit_id, value in (habits or {}).items():
                if value:
                    found[habit_id].add(date.fromisoformat(str(key)))
    return found


def done_days(root: Path, habit_id: str, year: int) -> set[date]:
    return {d for d in all_done(root).get(habit_id, set()) if d.year == year}


# --- history ---------------------------------------------------------------------------


def history(root: Path, limit: int = 200) -> list[HistoryEntry]:
    """The newest `limit` changes, newest first."""
    path = root / ACTIVITY_FILE
    if not path.exists():
        return []
    lines = path.read_text(encoding="utf-8").splitlines()
    entries: list[HistoryEntry] = []
    for line in reversed(lines[-limit:]):
        when, _, subject = line.partition("\t")
        if not subject:  # a blank or hand-edited line must not break the page
            continue
        match = HISTORY_RE.match(subject)
        entries.append(
            HistoryEntry(
                when=datetime.fromisoformat(when),
                subject=subject,
                habit_id=match["id"] if match else None,
                verb=match["verb"] if match else None,
                day=date.fromisoformat(match["day"]) if match else None,
            )
        )
    return entries


# --- to-dos (not habits): one-off tasks with a due day -----------------------------------


@dataclass(frozen=True)
class TaskDef:
    id: str
    title: str
    due: date
    done_on: date | None
    expires: bool = False  # if still open after its due day, it is dropped, not delayed


def load_tasks(root: Path) -> list[TaskDef]:
    path = root / TASKS_FILE
    if not path.exists():
        return []
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    tasks: list[TaskDef] = []
    for item in data.get("tasks", []):
        done = item.get("done_on")
        tasks.append(
            TaskDef(
                id=str(item["id"]),
                title=str(item["title"]),
                due=date.fromisoformat(str(item["due"])),
                done_on=date.fromisoformat(str(done)) if done else None,
                expires=bool(item.get("expires", False)),
            )
        )
    return tasks


def _save_tasks(root: Path, tasks: list[TaskDef], message: str) -> None:
    items = []
    for t in tasks:
        item: dict[str, Any] = {
            "id": t.id,
            "title": t.title,
            "due": t.due.isoformat(),
            "done_on": t.done_on.isoformat() if t.done_on else None,
        }
        if t.expires:
            item["expires"] = True
        items.append(item)
    _save(root, TASKS_FILE, {"tasks": items}, message)


def add_task(root: Path, title: str, due: date, expires: bool = False) -> TaskDef:
    title = " ".join(title.split())
    if not title:
        raise StoreError("a to-do needs a title")
    with _locked(root):
        tasks = load_tasks(root)
        task = TaskDef(secrets.token_hex(4), title, due, None, expires)
        _save_tasks(root, [*tasks, task], f"task: add {title}")
    return task


def set_task_done(root: Path, task_id: str, done: bool, today: date) -> bool:
    """Complete or reopen a to-do. Returns False if it was already in that state."""
    with _locked(root):
        tasks = load_tasks(root)
        matches = [i for i, t in enumerate(tasks) if t.id == task_id]
        if not matches:
            raise StoreError(f"unknown to-do: {task_id}")
        i = matches[0]
        task = tasks[i]
        if (task.done_on is not None) == done:
            return False
        tasks[i] = replace(task, done_on=today if done else None)
        verb = "done" if done else "reopen"
        _save_tasks(root, tasks, f"task: {verb} {task.title}")
    return True
