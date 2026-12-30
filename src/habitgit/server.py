"""Dashboard API, bound to 127.0.0.1 and guarded against cross-origin writes."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from datetime import date
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from habitgit import store
from habitgit.core import year_cells

PORT = 8765
ALLOWED_HOSTS = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}
ALLOWED_ORIGINS = {f"http://127.0.0.1:{PORT}", f"http://localhost:{PORT}"}
STATIC_DIR = Path(__file__).parent / "static"


class DayBody(BaseModel):
    done: bool


def create_app(root: Path) -> FastAPI:
    app = FastAPI(title="HabitGit", docs_url=None, redoc_url=None, openapi_url=None)

    @app.middleware("http")
    async def guard(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        # Host check blocks DNS rebinding; Origin + custom header block cross-site writes.
        if request.headers.get("host") not in ALLOWED_HOSTS:
            return JSONResponse({"detail": "bad host"}, status_code=403)
        if request.method not in ("GET", "HEAD"):
            origin = request.headers.get("origin")
            if origin not in ALLOWED_ORIGINS or request.headers.get("x-habitgit") != "1":
                return JSONResponse({"detail": "cross-origin write refused"}, status_code=403)
        response: Response = await call_next(request)
        return response

    @app.get("/api/habits")
    def habits() -> list[dict[str, Any]]:
        return store.load_habits(root)

    @app.get("/api/habits/{habit_id}/year/{year}")
    def year(habit_id: str, year: int) -> list[dict[str, Any]]:
        if habit_id not in store.habit_ids(root):
            raise HTTPException(404, "unknown habit")
        done = store.done_days(root, habit_id, year)
        cells = year_cells(year, done, date.today())
        return [{"day": c.day.isoformat(), "done": c.done, "future": c.future} for c in cells]

    @app.put("/api/habits/{habit_id}/days/{day}")
    def set_day(habit_id: str, day: str, body: DayBody) -> dict[str, bool]:
        try:
            changed = store.set_done(root, habit_id, date.fromisoformat(day), body.done)
        except store.StoreError as exc:
            raise HTTPException(400, str(exc)) from exc
        return {"changed": changed}

    if STATIC_DIR.joinpath("index.html").exists():
        app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="web")
    return app
