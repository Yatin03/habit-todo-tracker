"""Browser test for the Month grid: tick from a square, check the commit, then print."""

import os
from datetime import date
from pathlib import Path

import pytest

from habitgit import store

playwright_sync = pytest.importorskip("playwright.sync_api")


def test_tick_from_month_grid_and_print(running_app: tuple[str, Path], tmp_path: Path) -> None:
    base, root = running_app
    today = date.today().isoformat()
    launch: dict[str, object] = {"headless": True}
    if os.environ.get("HABITGIT_CHROMIUM"):
        launch["executable_path"] = os.environ["HABITGIT_CHROMIUM"]

    with playwright_sync.sync_playwright() as p:
        browser = p.chromium.launch(**launch)  # type: ignore[arg-type]
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        page.goto(f"{base}/#/month")
        square = page.locator(f'button[data-day="{today}"]')
        square.wait_for()
        with page.expect_response(
            lambda r: r.request.method == "PUT" and "/days/" in r.url
        ) as call:
            square.click()
        assert call.value.status == 200
        page.locator(f'button[data-day="{today}"][aria-pressed="true"]').wait_for()
        assert store.done_days(root, "reading", date.today().year) == {date.fromisoformat(today)}
        assert (
            store._git(root, "log", "-1", "--format=%s").strip() == f"habit(reading): done {today}"
        )

        # Print: the page gives a black and white A4 landscape sheet.
        page.emulate_media(media="print")
        page.pdf(
            path=str(tmp_path / "month.pdf"), format="A4", landscape=True, print_background=True
        )
        assert (tmp_path / "month.pdf").stat().st_size > 1000
        page.screenshot(
            path=os.environ.get("HABITGIT_PRINT_SHOT", str(tmp_path / "print.png")), full_page=True
        )
        browser.close()
