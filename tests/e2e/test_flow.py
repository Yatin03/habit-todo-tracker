"""One end-to-end flow in a real browser: tick, reload, undo, check the git history.

Set HABITGIT_CHROMIUM to reuse an existing Chromium binary. Otherwise Playwright's own
browser (`uv run playwright install chromium`) is used.
"""

import os
import socket
import threading
import time
from collections.abc import Iterator
from datetime import date
from pathlib import Path

import pytest
import uvicorn

from habitgit import store
from habitgit.core import Schedule
from habitgit.server import create_app

playwright_sync = pytest.importorskip("playwright.sync_api")


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


@pytest.fixture
def running_app(tmp_path: Path) -> Iterator[tuple[str, Path]]:
    root = tmp_path / "habitgit-data"
    store.init_repo(root)
    store.add_habit(root, "Reading", "book", "teal", Schedule("daily"))
    port = _free_port()
    config = uvicorn.Config(
        create_app(root, port=port), host="127.0.0.1", port=port, log_level="warning"
    )
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    for _ in range(100):
        if server.started:
            break
        time.sleep(0.05)
    yield f"http://127.0.0.1:{port}", root
    server.should_exit = True
    thread.join(timeout=5)


def test_tick_reload_undo_and_history(running_app: tuple[str, Path]) -> None:
    base, root = running_app
    before = int(store._git(root, "rev-list", "--count", "HEAD").strip())
    launch: dict[str, object] = {"headless": True}
    if os.environ.get("HABITGIT_CHROMIUM"):
        launch["executable_path"] = os.environ["HABITGIT_CHROMIUM"]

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

        with page.expect_response(
            lambda r: r.request.method == "PUT" and "/days/" in r.url
        ) as undo_call:
            page.get_by_role("button", name="Undo").click()
        assert undo_call.value.status == 200
        page.get_by_role("button", name="Tick Reading").wait_for()
        browser.close()

    today = date.today().isoformat()
    after = int(store._git(root, "rev-list", "--count", "HEAD").strip())
    assert after == before + 2  # one tick commit, one undo commit
    subjects = store._git(root, "log", "-2", "--format=%s").splitlines()
    assert subjects == [f"habit(reading): undo {today}", f"habit(reading): done {today}"]
    assert store.done_days(root, "reading", date.today().year) == set()
