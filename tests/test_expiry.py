"""Habits that end on a date, and to-dos that expire at the end of their day."""

from datetime import date, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from habit_todo_tracker import store
from habit_todo_tracker.core import HeatState, Schedule, current_streak, day_state, rate_parts_30
from habit_todo_tracker.server import PORT, create_app

TODAY = date(2026, 12, 30)
WRITE = {
    "host": f"127.0.0.1:{PORT}",
    "origin": f"http://127.0.0.1:{PORT}",
    "x-habit-todo": "1",
}


def _client(root: Path) -> TestClient:
    return TestClient(create_app(root, today_fn=lambda: TODAY), base_url=f"http://127.0.0.1:{PORT}")


def test_schedule_with_end_date_round_trips() -> None:
    schedule = Schedule.from_dict({"type": "daily", "ends": "2026-12-30"})
    assert schedule.ends == TODAY
    assert schedule.to_dict() == {"type": "daily", "ends": "2026-12-30"}
    assert Schedule.from_dict(schedule.to_dict()) == schedule


def test_schedule_without_end_date_is_unchanged() -> None:
    assert Schedule.from_dict({"type": "daily"}).to_dict() == {"type": "daily"}


def test_bad_end_date_is_refused() -> None:
    with pytest.raises(ValueError):
        Schedule.from_dict({"type": "daily", "ends": "soon"})


def test_days_after_the_end_are_ended_and_not_owed() -> None:
    schedule = Schedule("daily", ends=TODAY - timedelta(days=2))
    assert day_state(schedule, False, TODAY, TODAY) is HeatState.ENDED
    assert not schedule.is_slot(TODAY)
    assert rate_parts_30(schedule, set(), TODAY) == (0, 28)  # only the 28 days up to the end


def test_ended_habit_streak_is_not_broken_by_days_after_the_end() -> None:
    ends = TODAY - timedelta(days=3)
    done = {ends - timedelta(days=i) for i in range(4)}
    assert current_streak(Schedule("daily", ends=ends), done, TODAY) == 4


def test_one_day_habit_counts_only_its_day() -> None:
    schedule = Schedule("daily", ends=TODAY)
    assert day_state(schedule, False, TODAY, TODAY) is HeatState.OPEN
    assert day_state(schedule, False, TODAY + timedelta(days=1), TODAY) is HeatState.ENDED


def test_tick_after_the_end_is_refused(root: Path) -> None:
    ends = TODAY - timedelta(days=1)
    store.add_habit(root, "Pay rent", "book", "teal", Schedule("daily", ends=ends))
    with pytest.raises(store.StoreError, match="ended on 2026-12-29"):
        store.set_done(root, "pay-rent", TODAY, True, today=TODAY)


def test_one_day_habit_lifecycle_over_the_api(root: Path) -> None:
    client = _client(root)
    created = client.post(
        "/api/habits",
        json={
            "name": "Call mum",
            "icon": "heart",
            "colour": "rose",
            "schedule": {"type": "daily", "ends": TODAY.isoformat()},
        },
        headers=WRITE,
    )
    assert created.status_code == 201
    habit_id = created.json()["id"]
    assert (
        client.put(
            f"/api/habits/{habit_id}/days/2026-12-30", json={"done": True}, headers=WRITE
        ).status_code
        == 200
    )
    dashboard = client.get("/api/dashboard").json()
    habit = next(h for h in dashboard["habits"] if h["id"] == habit_id)
    assert habit["ended"] is False
    assert habit["schedule"]["ends"] == "2026-12-30"


def test_habit_ended_yesterday_is_flagged_and_not_ticked(root: Path) -> None:
    client = _client(root)
    yesterday = (TODAY - timedelta(days=1)).isoformat()
    client.post(
        "/api/habits",
        json={
            "name": "Old",
            "icon": "book",
            "colour": "teal",
            "schedule": {"type": "daily", "ends": yesterday},
        },
        headers=WRITE,
    )
    habit = next(h for h in client.get("/api/dashboard").json()["habits"] if h["id"] == "old")
    assert habit["ended"] is True
    response = client.put(
        f"/api/habits/old/days/{TODAY.isoformat()}", json={"done": True}, headers=WRITE
    )
    assert response.status_code == 400


def test_month_leaves_out_habits_that_ended_before_it(root: Path) -> None:
    store.add_habit(root, "Gone", "book", "teal", Schedule("daily", ends=date(2026, 11, 15)))
    client = _client(root)
    ids = [h["id"] for h in client.get("/api/month/2026/12").json()["habits"]]
    assert "gone" not in ids
    assert "reading" in ids
    november = client.get("/api/month/2026/11").json()
    assert "gone" in [h["id"] for h in november["habits"]]


def test_expiring_todo_is_dropped_not_delayed(root: Path) -> None:
    store.add_task(root, "Send the form", TODAY - timedelta(days=1), expires=True)
    store.add_task(root, "Send the invoice", TODAY - timedelta(days=1))
    titles = [t["title"] for t in _client(root).get("/api/dashboard").json()["tasks"]]
    assert titles == ["Send the invoice"]


def test_expiring_todo_due_today_is_shown_today(root: Path) -> None:
    store.add_task(root, "Call the bank", TODAY, expires=True)
    tasks = _client(root).get("/api/dashboard").json()["tasks"]
    assert [t["title"] for t in tasks] == ["Call the bank"]
    assert tasks[0]["expires"] is True
    assert tasks[0]["delay_days"] == 0


def test_expires_flag_is_saved_only_when_set(root: Path) -> None:
    store.add_task(root, "Plain", TODAY)
    store.add_task(root, "Today only", TODAY, expires=True)
    data = (root / store.TASKS_FILE).read_text()
    assert data.count("expires: true") == 1
    loaded = {t.title: t.expires for t in store.load_tasks(root)}
    assert loaded == {"Plain": False, "Today only": True}


def test_create_expiring_todo_over_the_api(root: Path) -> None:
    client = _client(root)
    response = client.post(
        "/api/tasks", json={"title": "Pay the bill", "expires": True}, headers=WRITE
    )
    assert response.status_code == 201
    assert store.load_tasks(root)[-1].expires is True
