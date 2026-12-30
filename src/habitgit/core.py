"""Pure date logic. No file, git, network or UI code lives here."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta


@dataclass(frozen=True)
class HeatCell:
    day: date
    done: bool
    future: bool


def year_cells(year: int, done: set[date], today: date) -> list[HeatCell]:
    """Every day of `year`, in order, with its done/future state."""
    day = date(year, 1, 1)
    cells: list[HeatCell] = []
    while day.year == year:
        cells.append(HeatCell(day=day, done=day in done, future=day > today))
        day += timedelta(days=1)
    return cells
