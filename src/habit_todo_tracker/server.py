"""Dashboard API, bound to 127.0.0.1 and guarded against cross-origin writes."""

from __future__ import annotations

import calendar
import os
from collections.abc import Awaitable, Callable, Iterable
from datetime import date
from pathlib import Path
from typing import Any, TypeVar

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from habit_todo_tracker import store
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
    task_delay,
    week_done,
    year_days,
)
from habit_todo_tracker.store import HabitDef

PORT = int(os.environ.get("HABIT_TODO_PORT", "8770"))
STATIC_DIR = Path(__file__).parent / "static"
T = TypeVar("T")


class ScheduleIn(BaseModel):
    type: str
    days: list[str] = []
    times: int = 0
    ends: str | None = None  # ISO date of the last day, or None for no end


class HabitIn(BaseModel):
    name: str
    icon: str
    colour: str
    schedule: ScheduleIn


class HabitPatch(BaseModel):
    name: str | None = None
    icon: str | None = None
    colour: str | None = None
    schedule: ScheduleIn | None = None
    archived: bool | None = None


class OrderIn(BaseModel):
    ids: list[str]


class DayBody(BaseModel):
    done: bool


class TaskIn(BaseModel):
    title: str
    due: str | None = None
    expires: bool = False


class TaskDone(BaseModel):
    done: bool


def _task_view(task: store.TaskDef, today: date) -> dict[str, Any]:
    return {
        "id": task.id,
        "title": task.title,
        "due": task.due.isoformat(),
        "done": task.done_on is not None,
        "expires": task.expires,
        "delay_days": task_delay(task.due, task.done_on, today),
    }


def _run(action: Callable[[], T]) -> T:
    """Turn domain errors into 400s with a readable message."""
    try:
        return action()
    except (store.StoreError, ValueError) as exc:
        raise HTTPException(400, str(exc)) from exc


def _schedule(data: ScheduleIn) -> Schedule:
    return Schedule.from_dict(data.model_dump())


def _habit_view(habit: HabitDef, done: set[date], today: date) -> dict[str, Any]:
    schedule = habit.schedule
    view: dict[str, Any] = {
        "id": habit.id,
        "name": habit.name,
        "icon": habit.icon,
        "colour": habit.colour,
        "archived": habit.archived,
        "ended": bool(schedule.ends and schedule.ends < today),
        "schedule": schedule.to_dict(),
        "scheduled_today": schedule.is_slot(today),
        "done_today": today in done,
        "current_streak": current_streak(schedule, done, today),
        "longest_streak": longest_streak(schedule, done, today),
        "rate_30": completion_rate_30(schedule, done, today),
        "week": None,
    }
    if schedule.kind == "per_week":
        view["week"] = {"done": week_done(done, today), "target": schedule.times}
    return view


def _dict_states(
    habits: Iterable[HabitDef], day: date, done: dict[str, set[date]], today: date
) -> dict[str, HeatState]:
    return {h.id: day_state(h.schedule, day in done.get(h.id, set()), day, today) for h in habits}


def create_app(
    root: Path,
    port: int = PORT,
    today_fn: Callable[[], date] = local_today,
) -> FastAPI:
    app = FastAPI(title="Habit & Todo Tracker", docs_url=None, redoc_url=None, openapi_url=None)
    allowed_hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
    allowed_origins = {f"http://127.0.0.1:{port}", f"http://localhost:{port}"}

    @app.middleware("http")
    async def guard(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        # Host check blocks DNS rebinding. Origin plus a custom header block cross-site writes.
        if request.headers.get("host") not in allowed_hosts:
            return JSONResponse({"detail": "bad host"}, status_code=403)
        if request.method not in ("GET", "HEAD"):
            origin = request.headers.get("origin")
            if origin not in allowed_origins or request.headers.get("x-habit-todo") != "1":
                return JSONResponse({"detail": "cross-origin write refused"}, status_code=403)
        response: Response = await call_next(request)
        return response

    @app.get("/api/dashboard")
    def dashboard() -> dict[str, Any]:
        today = today_fn()
        done = store.all_done(root)
        habits = store.load_habits(root)
        completed = owed = 0
        for habit in habits:
            if not habit.archived:
                c, o = rate_parts_30(habit.schedule, done.get(habit.id, set()), today)
                completed, owed = completed + c, owed + o
        return {
            "today": today.isoformat(),
            "habits": [_habit_view(h, done.get(h.id, set()), today) for h in habits],
            "overall_rate_30": completed / owed if owed else None,
            "tasks": [
                _task_view(t, today)
                for t in store.load_tasks(root)
                # Shown: due today, completed today, or still open from an earlier day
                # (unless it expires, then it is dropped rather than delayed).
                if t.due == today
                or t.done_on == today
                or (t.done_on is None and t.due < today and not t.expires)
            ],
        }

    @app.get("/api/year/{year}")
    def year(year: int) -> dict[str, Any]:
        today = today_fn()
        done = store.all_done(root)
        habits = store.load_habits(root)
        # Overall is the share of scheduled, active daily or weekday habits done that day.
        ratio_habits = [h for h in habits if not h.archived and h.schedule.kind != "per_week"]
        days = []
        for day in year_days(year):
            states = _dict_states(habits, day, done, today)
            overall = None
            if day <= today:
                overall = overall_level(states[h.id] for h in ratio_habits)
            days.append(
                {
                    "day": day.isoformat(),
                    "overall": overall,
                    "habits": {hid: st.value for hid, st in states.items()},
                }
            )
        return {"year": year, "today": today.isoformat(), "days": days}

    @app.get("/api/month/{year}/{month}")
    def month(year: int, month: int) -> dict[str, Any]:
        if not 1 <= month <= 12:
            raise HTTPException(400, "month must be between 1 and 12")
        today = today_fn()
        done = store.all_done(root)
        days = [date(year, month, n) for n in range(1, calendar.monthrange(year, month)[1] + 1)]
        # Habits that ended before this month are left out; ones ending later show "Ended" days.
        active = [
            h
            for h in store.load_habits(root)
            if not h.archived and (h.schedule.ends is None or h.schedule.ends >= days[0])
        ]
        return {
            "year": year,
            "month": month,
            "today": today.isoformat(),
            "days": [d.isoformat() for d in days],
            "totals": [sum(1 for h in active if d in done.get(h.id, set())) for d in days],
            "habits": [
                {
                    "id": h.id,
                    "name": h.name,
                    "icon": h.icon,
                    "colour": h.colour,
                    "done_count": sum(1 for d in days if d in done.get(h.id, set())),
                    "states": [
                        day_state(h.schedule, d in done.get(h.id, set()), d, today).value
                        for d in days
                    ],
                }
                for h in active
            ],
        }

    @app.get("/api/history")
    def history(limit: int = 200) -> list[dict[str, Any]]:
        return [
            {
                "when": e.when.isoformat(),
                "subject": e.subject,
                "habit_id": e.habit_id,
                "verb": e.verb,
                "day": e.day.isoformat() if e.day else None,
            }
            for e in _run(lambda: store.history(root, min(max(limit, 1), 1000)))
        ]

    @app.post("/api/habits", status_code=201)
    def create_habit(body: HabitIn) -> dict[str, Any]:
        habit = _run(
            lambda: store.add_habit(
                root, body.name, body.icon, body.colour, _schedule(body.schedule)
            )
        )
        return {"id": habit.id}

    @app.patch("/api/habits/{habit_id}")
    def patch_habit(habit_id: str, body: HabitPatch) -> dict[str, Any]:
        _run(
            lambda: store.update_habit(
                root,
                habit_id,
                name=body.name,
                icon=body.icon,
                colour=body.colour,
                schedule=_schedule(body.schedule) if body.schedule else None,
                archived=body.archived,
            )
        )
        return {"id": habit_id}

    @app.post("/api/tasks", status_code=201)
    def create_task(body: TaskIn) -> dict[str, str]:
        due = _run(lambda: date.fromisoformat(body.due) if body.due else today_fn())
        task = _run(lambda: store.add_task(root, body.title, due, body.expires))
        return {"id": task.id}

    @app.put("/api/tasks/{task_id}/done")
    def task_done(task_id: str, body: TaskDone) -> dict[str, bool]:
        changed = _run(lambda: store.set_task_done(root, task_id, body.done, today_fn()))
        return {"changed": changed}

    @app.put("/api/habits/order")
    def order_habits(body: OrderIn) -> dict[str, bool]:
        _run(lambda: store.reorder_habits(root, body.ids))
        return {"ok": True}

    @app.put("/api/habits/{habit_id}/days/{day}")
    def set_day(habit_id: str, day: str, body: DayBody) -> dict[str, bool]:
        changed = _run(
            lambda: store.set_done(
                root, habit_id, _run(lambda: date.fromisoformat(day)), body.done, today_fn()
            )
        )
        return {"changed": changed}

    if STATIC_DIR.joinpath("index.html").exists():
        app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="web")
    return app
