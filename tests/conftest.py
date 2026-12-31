from collections.abc import Iterator
from pathlib import Path

import pytest

from habit_todo_tracker import store
from habit_todo_tracker.core import Schedule


@pytest.fixture
def root(tmp_path: Path) -> Iterator[Path]:
    """A temporary data folder with one daily habit, 'reading'. Never touches real data."""
    data = tmp_path / "habit-todo-data"
    store.init_data(data)
    store.add_habit(data, "Reading", "book", "teal", Schedule("daily"))
    yield data


def change_count(root: Path) -> int:
    return len((root / store.ACTIVITY_FILE).read_text().splitlines())


def last_change(root: Path) -> str:
    return store.history(root)[0].subject
