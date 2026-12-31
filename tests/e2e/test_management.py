"""Browser test for habit management: add, reorder, edit a past day, archive and restore.

Every step is checked against the git history, not just the screen.
"""

import os
from datetime import date, timedelta
from pathlib import Path

import pytest

from habitgit import store

playwright_sync = pytest.importorskip("playwright.sync_api")


def _subjects(root: Path, n: int) -> list[str]:
    return store._git(root, "log", f"-{n}", "--format=%s").splitlines()


def test_add_reorder_edit_archive_restore(running_app: tuple[str, Path]) -> None:
    base, root = running_app
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    launch: dict[str, object] = {"headless": True}
    if os.environ.get("HABITGIT_CHROMIUM"):
        launch["executable_path"] = os.environ["HABITGIT_CHROMIUM"]

    with playwright_sync.sync_playwright() as p:
        browser = p.chromium.launch(**launch)  # type: ignore[arg-type]
        page = browser.new_page()
        page.goto(f"{base}/#/manage")

        # Add a habit through the form.
        page.get_by_role("button", name="Add habit").click()
        page.get_by_label("Name", exact=True).fill("Gym")
        page.get_by_text("Indigo", exact=True).click()
        with page.expect_response(
            lambda r: r.request.method == "POST" and "/api/habits" in r.url
        ) as created:
            page.get_by_role("button", name="Add habit").click()
        assert created.value.status == 201
        page.get_by_text("Gym", exact=True).first.wait_for()
        assert _subjects(root, 1) == ["habits: add gym"]

        # Reorder: move Gym above Reading.
        with page.expect_response(
            lambda r: r.request.method == "PUT" and "/api/habits/order" in r.url
        ):
            page.get_by_role("button", name="Move Gym up").click()
        assert _subjects(root, 1) == ["habits: reorder"]
        assert [h.id for h in store.load_habits(root)][0] == "gym"

        # Edit a past day from the Year view: mark Gym done yesterday.
        page.goto(f"{base}/#/stats")
        page.get_by_role("tab", name="Year").click()
        page.locator(f'g[data-day="{yesterday}"]').click()
        row = page.locator("li", has_text="Gym").filter(has_text="not done")
        with page.expect_response(lambda r: r.request.method == "PUT" and "/days/" in r.url):
            row.get_by_role("button", name="Mark done").click()
        assert _subjects(root, 1) == [f"habit(gym): done {yesterday}"]

        # Rename via Edit, keeping the id.
        page.goto(f"{base}/#/manage")
        page.get_by_role("button", name="Edit Gym").click()
        page.get_by_label("Name", exact=True).fill("Lift")
        with page.expect_response(
            lambda r: r.request.method == "PATCH" and "/api/habits/gym" in r.url
        ):
            page.get_by_role("button", name="Save changes").click()
        assert _subjects(root, 1) == ["habits: edit gym"]

        # Archive: confirm the dialog, then the habit moves to the archived list.
        page.once("dialog", lambda dialog: dialog.accept())
        with page.expect_response(
            lambda r: r.request.method == "PATCH" and "/api/habits/gym" in r.url
        ):
            page.get_by_role("button", name="Archive Lift").click()
        assert _subjects(root, 1) == ["habits: archive gym"]
        page.get_by_text("Archived (1)").click()
        page.get_by_role("button", name="Restore Lift").wait_for()

        # Restore brings it back and keeps its past tick.
        with page.expect_response(
            lambda r: r.request.method == "PATCH" and "/api/habits/gym" in r.url
        ):
            page.get_by_role("button", name="Restore Lift").click()
        assert _subjects(root, 1) == ["habits: restore gym"]
        assert store.done_days(root, "gym", date.today().year) == {date.fromisoformat(yesterday)}

        # History shows the whole story in plain words.
        page.goto(f"{base}/#/history")
        page.get_by_text("Added habit Lift").wait_for()
        page.get_by_text("Restored Lift").wait_for()
        browser.close()
