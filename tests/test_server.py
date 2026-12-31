from datetime import date
from pathlib import Path

from fastapi.testclient import TestClient

from habit_todo_tracker import store
from habit_todo_tracker.server import PORT, create_app
from tests.conftest import change_count

TODAY = date(2026, 12, 30)
HOST = {"host": f"127.0.0.1:{PORT}"}
WRITE = {**HOST, "origin": f"http://127.0.0.1:{PORT}", "x-habit-todo": "1"}


def _client(root: Path) -> TestClient:
    return TestClient(create_app(root, today_fn=lambda: TODAY), base_url=f"http://127.0.0.1:{PORT}")


def test_dashboard_reports_habits_and_stats(root: Path) -> None:
    store.set_done(root, "reading", TODAY, True, today=TODAY)
    body = _client(root).get("/api/dashboard", headers=HOST).json()
    assert body["today"] == "2026-12-30"
    habit = body["habits"][0]
    assert habit["id"] == "reading"
    assert habit["done_today"] is True
    assert habit["current_streak"] == 1
    assert habit["schedule"] == {"type": "daily"}


def test_year_endpoint_returns_every_day_with_states(root: Path) -> None:
    store.set_done(root, "reading", date(2026, 12, 29), True, today=TODAY)
    body = _client(root).get("/api/year/2026", headers=HOST).json()
    days = {d["day"]: d for d in body["days"]}
    assert len(body["days"]) == 365
    assert days["2026-12-29"]["habits"]["reading"] == "done"
    assert days["2026-12-28"]["habits"]["reading"] == "missed"
    assert days["2026-12-30"]["habits"]["reading"] == "open"
    assert days["2026-12-31"]["habits"]["reading"] == "future"
    assert days["2026-12-31"]["overall"] is None


def test_create_edit_archive_and_reorder_over_the_api(root: Path) -> None:
    client = _client(root)
    created = client.post(
        "/api/habits",
        json={
            "name": "Gym",
            "icon": "dumbbell",
            "colour": "indigo",
            "schedule": {"type": "per_week", "times": 3},
        },
        headers=WRITE,
    )
    assert created.status_code == 201 and created.json() == {"id": "gym"}
    assert client.patch("/api/habits/gym", json={"name": "Lift"}, headers=WRITE).status_code == 200
    assert (
        client.patch("/api/habits/gym", json={"archived": True}, headers=WRITE).status_code == 200
    )
    assert (
        client.put("/api/habits/order", json={"ids": ["gym", "reading"]}, headers=WRITE).status_code
        == 200
    )
    names = [h.name for h in store.load_habits(root)]
    assert names == ["Lift", "Reading"]


def test_bad_schedule_is_a_400_not_a_500(root: Path) -> None:
    bad = {
        "name": "X",
        "icon": "book",
        "colour": "teal",
        "schedule": {"type": "weekdays", "days": []},
    }
    response = _client(root).post("/api/habits", json=bad, headers=WRITE)
    assert response.status_code == 400
    assert "weekday" in response.json()["detail"]


def test_tick_over_the_api_is_logged_once(root: Path) -> None:
    client = _client(root)
    before = change_count(root)
    r = client.put("/api/habits/reading/days/2026-12-30", json={"done": True}, headers=WRITE)
    assert r.json() == {"changed": True}
    assert change_count(root) == before + 1


def test_future_tick_over_the_api_is_400(root: Path) -> None:
    r = _client(root).put("/api/habits/reading/days/2027-01-01", json={"done": True}, headers=WRITE)
    assert r.status_code == 400


def test_history_endpoint_returns_labelled_changes(root: Path) -> None:
    store.set_done(root, "reading", TODAY, True, today=TODAY)
    entries = _client(root).get("/api/history", headers=HOST).json()
    assert entries[0]["verb"] == "done" and entries[0]["day"] == "2026-12-30"


def test_cross_origin_write_is_refused(root: Path) -> None:
    client = _client(root)
    evil = {**WRITE, "origin": "https://evil.example"}
    before = change_count(root)
    r = client.put("/api/habits/reading/days/2026-12-30", json={"done": True}, headers=evil)
    assert r.status_code == 403
    assert change_count(root) == before


def test_write_without_custom_header_is_refused(root: Path) -> None:
    client = _client(root)
    no_header = {k: v for k, v in WRITE.items() if k != "x-habit-todo"}
    r = client.put("/api/habits/reading/days/2026-12-30", json={"done": True}, headers=no_header)
    assert r.status_code == 403


def test_write_without_origin_is_refused(root: Path) -> None:
    client = _client(root)
    no_origin = {k: v for k, v in WRITE.items() if k != "origin"}
    r = client.put("/api/habits/reading/days/2026-12-30", json={"done": True}, headers=no_origin)
    assert r.status_code == 403


def test_dns_rebinding_host_is_refused(root: Path) -> None:
    client = _client(root)
    assert client.get("/api/dashboard", headers={"host": f"evil.example:{PORT}"}).status_code == 403


def test_month_endpoint_counts_ticks_and_states(root: Path) -> None:
    store.set_done(root, "reading", date(2026, 12, 3), True, today=TODAY)
    store.set_done(root, "reading", date(2026, 12, 5), True, today=TODAY)
    body = _client(root).get("/api/month/2026/12", headers=HOST).json()
    assert len(body["days"]) == 31
    habit = body["habits"][0]
    assert habit["done_count"] == 2
    assert habit["states"][2] == "done"  # 3 Dec
    assert habit["states"][3] == "missed"  # 4 Dec
    assert habit["states"][29] == "open"  # 30 Dec, today
    assert habit["states"][30] == "future"  # 31 Dec
    assert body["totals"][4] == 1  # 5 Dec: one habit done


def test_month_endpoint_rejects_bad_month(root: Path) -> None:
    assert _client(root).get("/api/month/2026/13", headers=HOST).status_code == 400


def test_dashboard_lists_todays_todos_and_delayed_ones(root: Path) -> None:
    store.add_task(root, "Send invoice", date(2026, 12, 27))  # three days late
    store.add_task(root, "Buy milk", TODAY)
    store.add_task(root, "Future thing", date(2027, 1, 5))  # not shown yet
    tasks = _client(root).get("/api/dashboard", headers=HOST).json()["tasks"]
    by_title = {t["title"]: t for t in tasks}
    assert set(by_title) == {"Send invoice", "Buy milk"}
    assert by_title["Send invoice"]["delay_days"] == 3
    assert by_title["Buy milk"]["delay_days"] == 0


def test_create_and_complete_todo_over_the_api(root: Path) -> None:
    client = _client(root)
    created = client.post(
        "/api/tasks", json={"title": "Water plants", "due": "2026-12-29"}, headers=WRITE
    )
    assert created.status_code == 201
    task_id = created.json()["id"]
    done = client.put(f"/api/tasks/{task_id}/done", json={"done": True}, headers=WRITE)
    assert done.json() == {"changed": True}
    tasks = client.get("/api/dashboard", headers=HOST).json()["tasks"]
    assert tasks[0]["done"] is True and tasks[0]["delay_days"] == 0


def test_bad_todo_date_is_a_400(root: Path) -> None:
    r = _client(root).post("/api/tasks", json={"title": "X", "due": "tomorrow"}, headers=WRITE)
    assert r.status_code == 400


def test_dashboard_works_before_the_data_folder_exists(tmp_path: Path) -> None:
    client = TestClient(
        create_app(tmp_path / "missing", today_fn=lambda: TODAY),
        base_url=f"http://127.0.0.1:{PORT}",
    )
    r = client.get("/api/dashboard", headers=HOST)
    assert r.status_code == 200
    assert r.json()["habits"] == [] and r.json()["tasks"] == []
