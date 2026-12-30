"""Made-up data for `habitgit --demo`. Never touches a real data repo."""

from __future__ import annotations

import os
import random
import subprocess
from datetime import date, timedelta
from pathlib import Path

import yaml

from habitgit import store
from habitgit.core import Schedule, local_today

DEMO_DAYS = 365


def seed_demo(root: Path, today: date | None = None, seed: int = 7) -> None:
    """Create a data repo with a year of invented ticks, in one commit."""
    # The demo repo has its own commits. Use fallback identity so it works on any machine.
    for var, value in (
        ("GIT_AUTHOR_NAME", "HabitGit demo"),
        ("GIT_AUTHOR_EMAIL", "demo@habitgit.invalid"),
        ("GIT_COMMITTER_NAME", "HabitGit demo"),
        ("GIT_COMMITTER_EMAIL", "demo@habitgit.invalid"),
    ):
        os.environ.setdefault(var, value)

    today = today or local_today()
    rng = random.Random(seed)
    store.init_repo(root)
    store.add_habit(root, "Reading", "book", "teal", Schedule("daily"))
    store.add_habit(root, "Drink water", "droplet", "sky", Schedule("daily"))
    store.add_habit(root, "Gym", "dumbbell", "indigo", Schedule("per_week", times=3))
    store.add_habit(
        root, "Side project", "code", "amber", Schedule("weekdays", days=frozenset(range(5)))
    )
    store.add_habit(root, "Meditate", "moon", "violet", Schedule("daily"))
    store.update_habit(root, "meditate", archived=True)

    start = today - timedelta(days=DEMO_DAYS - 1)
    months: dict[Path, dict[str, dict[str, bool]]] = {}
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
            path = root / "log" / f"{day.year:04d}" / f"{day.month:02d}.yaml"
            months.setdefault(path, {})[day.isoformat()] = ticks
    for path, data in months.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(yaml.safe_dump(data, sort_keys=True))
    subprocess.run(["git", "-C", str(root), "add", "-A"], check=True, capture_output=True)
    subprocess.run(
        ["git", "-C", str(root), "commit", "-q", "-m", "demo: a year of made-up ticks"],
        check=True,
        capture_output=True,
    )
