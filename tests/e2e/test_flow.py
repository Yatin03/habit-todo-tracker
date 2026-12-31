"""One end-to-end flow in a real browser: tick, reload, undo, check the history.

Set HABIT_TODO_CHROMIUM to reuse an existing Chromium binary. Otherwise Playwright's own
browser (`uv run playwright install chromium`) is used.
"""

import os
from datetime import date
from pathlib import Path

import pytest

from habit_todo_tracker import store
from tests.conftest import change_count

playwright_sync = pytest.importorskip("playwright.sync_api")


def test_tick_reload_undo_and_history(running_app: tuple[str, Path]) -> None:
    base, root = running_app
    before = change_count(root)
    launch: dict[str, object] = {"headless": True}
    if os.environ.get("HABIT_TODO_CHROMIUM"):
        launch["executable_path"] = os.environ["HABIT_TODO_CHROMIUM"]

    with playwright_sync.sync_playwright() as p:
        browser = p.chromium.launch(**launch)  # type: ignore[arg-type]
        page = browser.new_page()
        page.goto(f"{base}/#/today")
        tick = page.get_by_role("button", name="Tick Reading")
        tick.wait_for()
        with page.expect_response(
            lambda r: r.request.method == "PUT" and "/days/" in r.url
        ) as tick_call:
            tick.click()
        assert tick_call.value.status == 200
        page.get_by_text("Done today").wait_for()

        page.reload()
        page.get_by_text("Done today").wait_for()  # the tick survived a reload
        page.set_viewport_size({"width": 375, "height": 800})
        name = page.get_by_text("Reading", exact=True)
        # On a phone the name must stay readable next to the Done and Undo buttons.
        assert name.evaluate("e => e.scrollWidth <= e.clientWidth && e.clientWidth > 50")

        with page.expect_response(
            lambda r: r.request.method == "PUT" and "/days/" in r.url
        ) as undo_call:
            page.get_by_role("button", name="Undo").click()
        assert undo_call.value.status == 200
        page.get_by_role("button", name="Tick Reading").wait_for()
        browser.close()

    today = date.today().isoformat()
    after = change_count(root)
    assert after == before + 2  # one tick, one undo
    subjects = [e.subject for e in store.history(root, 2)]
    assert subjects == [f"habit(reading): undo {today}", f"habit(reading): done {today}"]
    assert store.done_days(root, "reading", date.today().year) == set()
