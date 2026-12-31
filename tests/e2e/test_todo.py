"""Browser test for daily to-dos: add one due yesterday, see it delayed in red, then complete it."""

import os
from datetime import date, timedelta
from pathlib import Path

import pytest

from habitgit import store

playwright_sync = pytest.importorskip("playwright.sync_api")


def test_overdue_todo_shows_delayed_then_completes(running_app: tuple[str, Path]) -> None:
    base, root = running_app
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    launch: dict[str, object] = {"headless": True}
    if os.environ.get("HABITGIT_CHROMIUM"):
        launch["executable_path"] = os.environ["HABITGIT_CHROMIUM"]

    with playwright_sync.sync_playwright() as p:
        browser = p.chromium.launch(**launch)  # type: ignore[arg-type]
        page = browser.new_page()
        page.goto(f"{base}/#/today")
        page.get_by_label("New to-do").fill("Send the invoice")
        page.get_by_label("Due").fill(yesterday)
        # Expiry is on by default; untick it so the to-do is delayed rather than dropped.
        page.get_by_role("checkbox", name="Expires at end of day").uncheck()
        with page.expect_response(
            lambda r: r.request.method == "POST" and "/api/tasks" in r.url
        ) as created:
            page.get_by_role("button", name="Add to-do").click()
        assert created.value.status == 201

        # Not done on its day: it moves to the red Delayed section, at the bottom.
        delayed = page.get_by_role("list", name="Delayed to-dos")
        delayed.get_by_text("Send the invoice").wait_for()
        assert "Delayed 1 day" in delayed.inner_text()
        assert store._git(root, "log", "-1", "--format=%s").strip() == "task: add Send the invoice"

        # Mark done: it leaves the red section and is recorded as a commit.
        with page.expect_response(lambda r: r.request.method == "PUT" and "/done" in r.url) as done:
            delayed.get_by_role("button", name="Mark done").click()
        assert done.value.status == 200
        page.get_by_role("list", name="Delayed to-dos").wait_for(state="detached")
        assert store._git(root, "log", "-1", "--format=%s").strip() == "task: done Send the invoice"
        browser.close()
