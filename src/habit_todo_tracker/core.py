"""Pure schedule, streak and heatmap logic. No file, git, network or UI code lives here.

Rules (see README "How streaks work"):
- A day is local time. Tests inject `today`; production passes `local_today()`.
- Unscheduled days never break a streak and are never a miss.
- Today never breaks a streak until the day ends.
- Per-week habits count Monday-to-Sunday weeks; the current week is open until it ends.
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from enum import StrEnum
from typing import Any

WEEKDAY_NAMES = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
ICONS = (
    "book",
    "droplet",
    "dumbbell",
    "moon",
    "pen",
    "heart",
    "code",
    "sun",
    "leaf",
    "music",
    "coffee",
    "footprints",
)
COLOURS = ("teal", "indigo", "amber", "rose", "sky", "violet")
SCHEDULE_TYPES = ("daily", "weekdays", "per_week")
WINDOW_DAYS = 30
ONE_DAY = timedelta(days=1)
ONE_WEEK = timedelta(days=7)


class HeatState(StrEnum):
    DONE = "done"
    MISSED = "missed"  # scheduled, past, not done
    SKIPPED = "skipped"  # not scheduled
    OPEN = "open"  # scheduled today, not done yet
    FUTURE = "future"
    NEUTRAL = "neutral"  # per-week habit, not done (no single day is owed)
    ENDED = "ended"  # after the habit's end date


def local_today(now: datetime | None = None) -> date:
    """The local calendar date. Pass an aware datetime to test timezone boundaries."""
    return (now or datetime.now().astimezone()).date()


def _monday(day: date) -> date:
    return day - timedelta(days=day.weekday())


@dataclass(frozen=True)
class Schedule:
    kind: str
    days: frozenset[int] = frozenset()  # 0 = Monday, used by weekdays
    times: int = 0  # used by per_week
    ends: date | None = None  # last day the habit runs; None means no end

    def __post_init__(self) -> None:
        if self.kind not in SCHEDULE_TYPES:
            raise ValueError(f"unknown schedule: {self.kind}")
        if self.kind == "weekdays" and not self.days:
            raise ValueError("pick at least one weekday")
        if not all(0 <= d <= 6 for d in self.days):
            raise ValueError("invalid weekday")
        if self.kind == "per_week" and not 1 <= self.times <= 7:
            raise ValueError("times per week must be between 1 and 7")

    def is_slot(self, day: date) -> bool:
        """Does a single day owe a tick? Per-week habits have no daily slots."""
        if self.ends and day > self.ends:
            return False
        if self.kind == "daily":
            return True
        if self.kind == "weekdays":
            return day.weekday() in self.days
        return False

    def to_dict(self) -> dict[str, Any]:
        data: dict[str, Any] = {"type": self.kind}
        if self.kind == "weekdays":
            data["days"] = [WEEKDAY_NAMES[d] for d in sorted(self.days)]
        if self.kind == "per_week":
            data["times"] = self.times
        if self.ends:
            data["ends"] = self.ends.isoformat()
        return data

    @classmethod
    def from_dict(cls, data: Mapping[str, Any]) -> Schedule:
        kind = str(data.get("type", ""))
        if kind == "weekdays":
            names = data.get("days", [])
            try:
                days = frozenset(WEEKDAY_NAMES.index(str(n)) for n in names)
            except ValueError as exc:
                raise ValueError("unknown weekday name") from exc
            return cls(kind, days=days)
        ends = date.fromisoformat(str(data["ends"])) if data.get("ends") else None
        if kind == "per_week":
            return cls(kind, times=int(data.get("times", 0)), ends=ends)
        return cls(kind, days=frozenset(), ends=ends)


def day_state(schedule: Schedule, done: bool, day: date, today: date) -> HeatState:
    if schedule.ends and day > schedule.ends:
        return HeatState.ENDED
    if day > today:
        return HeatState.FUTURE
    if done:
        return HeatState.DONE
    if schedule.kind == "per_week":
        return HeatState.NEUTRAL
    if schedule.is_slot(day):
        return HeatState.OPEN if day == today else HeatState.MISSED
    return HeatState.SKIPPED


def _past(done: Iterable[date], today: date) -> set[date]:
    return {d for d in done if d <= today}


def week_done(done: Iterable[date], today: date) -> int:
    """Ticks in the Monday-to-Sunday week containing `today`."""
    start = _monday(today)
    return sum(1 for d in _past(done, today) if start <= d <= today)


def current_streak(schedule: Schedule, done: Iterable[date], today: date) -> int:
    days = _past(done, today)
    if not days:
        return 0
    if schedule.kind == "per_week":
        counts = Counter(_monday(d) for d in days)
        # An ended habit's streak is counted up to its last week, not up to today.
        current = _monday(min(today, schedule.ends) if schedule.ends else today)
        streak = 1 if counts[current] >= schedule.times else 0
        week = current - ONE_WEEK
        while counts[week] >= schedule.times:
            streak += 1
            week -= ONE_WEEK
        return streak
    streak = 0
    day = today
    floor = min(days)
    while day >= floor:
        if day in days:
            streak += 1
        elif schedule.is_slot(day) and day != today:
            break
        day -= ONE_DAY
    return streak


def longest_streak(schedule: Schedule, done: Iterable[date], today: date) -> int:
    days = _past(done, today)
    if not days:
        return 0
    best = run = 0
    if schedule.kind == "per_week":
        counts = Counter(_monday(d) for d in days)
        current = _monday(today)
        week = min(counts)
        while week <= current:
            if counts[week] >= schedule.times:
                run += 1
                best = max(best, run)
            elif week != current:
                run = 0
            week += ONE_WEEK
        return best
    day = min(days)
    while day <= today:
        if day in days:
            run += 1
            best = max(best, run)
        elif schedule.is_slot(day) and day != today:
            run = 0
        day += ONE_DAY
    return best


def rate_parts_30(schedule: Schedule, done: Iterable[date], today: date) -> tuple[int, int]:
    """(completed, owed) over the 30 days ending today.

    Daily and weekday habits: scheduled days in the window. Today is left out while
    it is still open. Per-week habits: each Monday-to-Sunday week touching the window
    owes `times`, capped at `times` per week. The current week is left out until it
    reaches its target.
    """
    days = _past(done, today)
    start = today - timedelta(days=WINDOW_DAYS - 1)
    completed = owed = 0
    if schedule.kind == "per_week":
        counts = Counter(_monday(d) for d in days)
        current = _monday(today)
        week = _monday(start)
        while week <= current:
            if schedule.ends and week > schedule.ends:
                break
            n = counts[week]
            if not (week == current and n < schedule.times):
                completed += min(n, schedule.times)
                owed += schedule.times
            week += ONE_WEEK
        return completed, owed
    day = start
    while day <= today:
        if schedule.is_slot(day) and not (day == today and day not in days):
            owed += 1
            if day in days:
                completed += 1
        day += ONE_DAY
    return completed, owed


def completion_rate_30(schedule: Schedule, done: Iterable[date], today: date) -> float | None:
    completed, owed = rate_parts_30(schedule, done, today)
    return completed / owed if owed else None


def overall_level(states: Iterable[HeatState]) -> int | None:
    """Overall heatmap intensity 0-4 for one day, from the day states of scheduled habits.

    None means nothing was scheduled that day (shown as a dotted cell).
    Thresholds are exact integer comparisons: below 1/3, below 2/3, below all, all.
    """
    slots = [s for s in states if s in (HeatState.DONE, HeatState.MISSED, HeatState.OPEN)]
    if not slots:
        return None
    total = len(slots)
    done = sum(1 for s in slots if s is HeatState.DONE)
    if done == total:
        return 4
    if done == 0:
        return 0
    if done * 3 < total:
        return 1
    if done * 3 < total * 2:
        return 2
    return 3


def year_days(year: int) -> list[date]:
    day = date(year, 1, 1)
    days: list[date] = []
    while day.year == year:
        days.append(day)
        day += ONE_DAY
    return days


def task_delay(due: date, done_on: date | None, today: date) -> int:
    """Days a to-do is late. Zero when it is done, due today, or not yet due."""
    if done_on is not None or due >= today:
        return 0
    return (today - due).days
