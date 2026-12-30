from datetime import date

from habitgit.core import year_cells


def test_leap_year_has_366_days_and_2026_has_365() -> None:
    assert len(year_cells(2028, set(), date(2028, 1, 1))) == 366
    assert len(year_cells(2026, set(), date(2026, 1, 1))) == 365


def test_done_and_future_flags() -> None:
    today = date(2026, 3, 10)
    done = {date(2026, 3, 9)}
    cells = {c.day: c for c in year_cells(2026, done, today)}
    assert cells[date(2026, 3, 9)].done and not cells[date(2026, 3, 9)].future
    assert not cells[date(2026, 3, 10)].future  # today is not future
    assert cells[date(2026, 3, 11)].future
