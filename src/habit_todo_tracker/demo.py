"""Made-up data for `habit-todo --demo`. Never touches real data."""

from __future__ import annotations

import random
from datetime import date, timedelta
from pathlib import Path

from habit_todo_tracker import store
from habit_todo_tracker.core import Schedule, local_today

DEMO_DAYS = 365


def seed_demo(root: Path, today: date | None = None, seed: int = 7) -> None:
    """Create a data folder with a year of invented ticks."""
    today = today or local_today()
    rng = random.Random(seed)
    store.init_data(root)
    store.add_habit(root, "Reading", "book", "teal", Schedule("daily"))
    store.add_habit(root, "Drink water", "droplet", "sky", Schedule("daily"))
    store.add_habit(root, "Gym", "dumbbell", "indigo", Schedule("per_week", times=3))
    store.add_habit(
        root, "Side project", "code", "amber", Schedule("weekdays", days=frozenset(range(5)))
    )
    store.add_habit(root, "Meditate", "moon", "violet", Schedule("daily"))
    store.update_habit(root, "meditate", archived=True)

    start = today - timedelta(days=DEMO_DAYS - 1)
    months: dict[str, dict[str, dict[str, bool]]] = {}
    for offset in range(DEMO_DAYS):
        day = start + timedelta(days=offset)
        ticks: dict[str, bool] = {}
        if rng.random() < 0.85:
            ticks["reading"] = True
        if rng.random() < 0.7:
            ticks["drink-water"] = True
        if rng.random() < 0.45:
            ticks["gym"] = True
        if day.weekday() < 5 and rng.random() < 0.6:
            ticks["side-project"] = True
        if rng.random() < 0.5:
            ticks["meditate"] = True
        if ticks:
            name = f"log/{day.year:04d}/{day.month:02d}.yaml"
            months.setdefault(name, {})[day.isoformat()] = ticks
    # One log line per month, not one per tick, so the demo's History page stays readable.
    for name, data in months.items():
        store._save(root, name, data, f"demo: ticks for {name[4:11].replace('/', '-')}")
