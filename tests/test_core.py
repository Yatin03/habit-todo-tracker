from datetime import date, datetime, timedelta, timezone

import pytest

from habit_todo_tracker.core import (
    HeatState,
    Schedule,
    completion_rate_30,
    current_streak,
    day_state,
    local_today,
    longest_streak,
    overall_level,
    rate_parts_30,
    week_done,
    year_days,
)

DAILY = Schedule("daily")
WEEKDAYS = Schedule("weekdays", days=frozenset(range(5)))  # Mon-Fri
THREE_A_WEEK = Schedule("per_week", times=3)


def span(start: date, end: date) -> set[date]:
    return {start + timedelta(days=i) for i in range((end - start).days + 1)}


# 2026-12-28 is a Monday.
MON = date(2026, 12, 28)


# --- schedules -------------------------------------------------------------------------


def test_schedule_round_trips_through_dict() -> None:
    assert Schedule.from_dict(WEEKDAYS.to_dict()) == WEEKDAYS
    assert Schedule.from_dict(THREE_A_WEEK.to_dict()) == THREE_A_WEEK
    assert WEEKDAYS.to_dict() == {"type": "weekdays", "days": ["mon", "tue", "wed", "thu", "fri"]}


@pytest.mark.parametrize(
    "build",
    [
        lambda: Schedule("weekdays"),
        lambda: Schedule("per_week", times=0),
        lambda: Schedule("per_week", times=8),
        lambda: Schedule("monthly"),
        lambda: Schedule.from_dict({"type": "weekdays", "days": ["funday"]}),
    ],
)
def test_invalid_schedules_are_refused(build) -> None:  # type: ignore[no-untyped-def]
    with pytest.raises(ValueError):
        build()


def test_weekday_slots() -> None:
    assert WEEKDAYS.is_slot(MON) and not WEEKDAYS.is_slot(MON + timedelta(days=5))
    assert not THREE_A_WEEK.is_slot(MON)  # per-week habits have no daily slot


# --- day states ------------------------------------------------------------------------


def test_day_states() -> None:
    today = date(2026, 12, 30)
    assert day_state(DAILY, False, today + timedelta(1), today) is HeatState.FUTURE
    assert day_state(DAILY, True, today, today) is HeatState.DONE
    assert day_state(DAILY, False, today, today) is HeatState.OPEN
    assert day_state(DAILY, False, today - timedelta(1), today) is HeatState.MISSED
    sat = date(2027, 1, 2)
    assert day_state(WEEKDAYS, False, sat, date(2027, 1, 4)) is HeatState.SKIPPED
    assert day_state(THREE_A_WEEK, False, MON, date(2027, 1, 4)) is HeatState.NEUTRAL


# --- streaks: daily --------------------------------------------------------------------


def test_daily_streak_counts_back_from_yesterday_when_today_is_open() -> None:
    today = date(2026, 12, 30)
    assert current_streak(DAILY, span(date(2026, 12, 26), date(2026, 12, 29)), today) == 4


def test_today_counts_when_done() -> None:
    today = date(2026, 12, 30)
    assert current_streak(DAILY, span(date(2026, 12, 27), today), today) == 4


def test_a_missed_past_day_breaks_the_streak() -> None:
    today = date(2026, 12, 30)
    done = {date(2026, 12, 28), date(2026, 12, 29), today}  # 27th missed
    assert current_streak(DAILY, done, today) == 3


def test_no_ticks_means_no_streak() -> None:
    assert current_streak(DAILY, set(), date(2026, 12, 30)) == 0
    assert longest_streak(DAILY, set(), date(2026, 12, 30)) == 0


def test_longest_streak_is_the_best_run_ever() -> None:
    today = date(2027, 1, 9)
    done = span(date(2027, 1, 1), date(2027, 1, 3)) | span(date(2027, 1, 5), today)
    assert longest_streak(DAILY, done, today) == 5
    assert current_streak(DAILY, done, today) == 5


def test_streak_crosses_leap_day() -> None:
    today = date(2028, 3, 1)
    assert current_streak(DAILY, span(date(2028, 2, 27), today), today) == 4
    assert longest_streak(DAILY, span(date(2028, 2, 27), today), today) == 4


def test_streak_crosses_new_year() -> None:
    today = date(2027, 1, 1)
    assert current_streak(DAILY, {date(2026, 12, 31), today}, today) == 2


def test_future_ticks_are_ignored_for_streaks() -> None:
    today = date(2026, 12, 30)
    assert current_streak(DAILY, {today, today + timedelta(1)}, today) == 1


# --- streaks: weekdays -----------------------------------------------------------------


def test_weekend_does_not_break_a_weekday_streak() -> None:
    # Mon 4 Jan 2027 is today. Fri 1 Jan done, Sat and Sun skipped, Mon done.
    today = date(2027, 1, 4)
    assert current_streak(WEEKDAYS, {date(2027, 1, 1), today}, today) == 2


def test_missed_weekday_breaks_it() -> None:
    today = date(2027, 1, 4)
    done = {date(2026, 12, 30), date(2027, 1, 1), today}  # Thu 31 Dec missed
    assert current_streak(WEEKDAYS, done, today) == 2


def test_tick_on_an_unscheduled_day_counts_but_does_not_break() -> None:
    today = date(2027, 1, 4)
    done = {date(2027, 1, 2), date(2027, 1, 1), today}  # Sat bonus tick
    assert current_streak(WEEKDAYS, done, today) == 3


def test_unscheduled_today_does_not_break_or_count() -> None:
    today = date(2027, 1, 2)  # Saturday
    assert current_streak(WEEKDAYS, {date(2027, 1, 1)}, today) == 1


# --- streaks: per week -----------------------------------------------------------------


def _week(monday: date, n: int) -> set[date]:
    return {monday + timedelta(days=i) for i in range(n)}


def test_per_week_streak_counts_weeks_and_open_week_does_not_break() -> None:
    today = date(2027, 1, 6)  # Wed, in week of Mon 4 Jan
    done = _week(date(2026, 12, 21), 3) | _week(MON, 3)  # two full weeks before this one
    assert current_streak(THREE_A_WEEK, done, today) == 2
    # Current week reaches target: it counts too.
    done |= _week(date(2027, 1, 4), 3)
    assert current_streak(THREE_A_WEEK, done, today) == 3


def test_failed_past_week_breaks_per_week_streak() -> None:
    today = date(2027, 1, 6)
    done = _week(MON, 2) | _week(date(2027, 1, 4), 3)  # 2 of 3 last week
    assert current_streak(THREE_A_WEEK, done, today) == 1


def test_extra_ticks_in_a_week_still_count_once_as_a_success() -> None:
    today = date(2027, 1, 6)
    done = _week(MON, 6) | _week(date(2027, 1, 4), 1)
    assert current_streak(THREE_A_WEEK, done, today) == 1
    assert longest_streak(THREE_A_WEEK, done, today) == 1


def test_week_done_counts_current_week_only() -> None:
    today = date(2027, 1, 6)
    assert week_done(_week(MON, 6) | _week(date(2027, 1, 4), 2), today) == 2


# --- 30-day rate -----------------------------------------------------------------------


def test_daily_rate_leaves_open_today_out() -> None:
    today = date(2026, 12, 30)
    done = span(date(2026, 12, 16), date(2026, 12, 29))  # 14 days, today not done yet
    assert rate_parts_30(DAILY, done, today) == (14, 29)
    assert completion_rate_30(DAILY, done, today) == pytest.approx(14 / 29)


def test_daily_rate_includes_today_once_done() -> None:
    today = date(2026, 12, 30)
    assert rate_parts_30(DAILY, {today}, today) == (1, 30)


def test_weekday_rate_only_counts_scheduled_days() -> None:
    today = date(2027, 1, 4)  # Mon
    done = {date(2027, 1, 1), today}
    completed, owed = rate_parts_30(WEEKDAYS, done, today)
    assert completed == 2
    assert owed == 21  # Mon-Fri days in the 30-day window (checked with Python)


def test_per_week_rate_caps_each_week_and_skips_open_week() -> None:
    today = date(2026, 12, 30)  # open week starts Mon 28 Dec
    done = (
        _week(date(2026, 12, 1), 2)  # week of 30 Nov: 2 of 3 (day 1 of window)
        | _week(date(2026, 12, 7), 2)  # week of 7 Dec: 2 of 3
        | _week(date(2026, 12, 14), 4)  # week of 14 Dec: 4, capped at 3
    )
    completed, owed = rate_parts_30(THREE_A_WEEK, done, today)
    assert (completed, owed) == (2 + 2 + 3, 3 * 4)


def test_rate_is_zero_when_owed_but_nothing_done() -> None:
    today = date(2027, 1, 4)
    assert completion_rate_30(Schedule("weekdays", days=frozenset({6})), set(), today) == 0.0


# --- overall heatmap -------------------------------------------------------------------


@pytest.mark.parametrize(
    ("states", "level"),
    [
        ([], None),
        ([HeatState.SKIPPED], None),
        ([HeatState.MISSED, HeatState.MISSED], 0),
        ([HeatState.DONE, HeatState.MISSED, HeatState.MISSED], 2),
        ([HeatState.DONE, HeatState.MISSED, HeatState.MISSED, HeatState.MISSED], 1),
        ([HeatState.DONE, HeatState.DONE, HeatState.MISSED], 3),
        ([HeatState.DONE, HeatState.OPEN], 2),
        ([HeatState.DONE, HeatState.DONE], 4),
    ],
)
def test_overall_level(states: list[HeatState], level: int | None) -> None:
    assert overall_level(states) == level


# --- timezones and calendars -----------------------------------------------------------


def test_local_today_uses_the_given_zone_not_utc() -> None:
    west = timezone(timedelta(hours=-5))
    late = datetime(2026, 12, 31, 23, 30, tzinfo=west)  # is already 1 Jan in UTC
    assert local_today(late) == date(2026, 12, 31)


def test_year_has_365_or_366_days() -> None:
    assert len(year_days(2026)) == 365
    assert len(year_days(2028)) == 366
    assert date(2028, 2, 29) in year_days(2028)


def test_task_delay_counts_days_late_only_when_open_and_past_due() -> None:
    from habit_todo_tracker.core import task_delay

    today = date(2026, 12, 30)
    assert task_delay(date(2026, 12, 27), None, today) == 3  # open, three days late
    assert task_delay(date(2026, 12, 27), date(2026, 12, 29), today) == 0  # done late
    assert task_delay(today, None, today) == 0  # due today, not late yet
    assert task_delay(date(2027, 1, 2), None, today) == 0  # future
