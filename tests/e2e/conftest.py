import socket
import threading
import time
from collections.abc import Iterator
from pathlib import Path

import pytest
import uvicorn

from habitgit import store
from habitgit.core import Schedule
from habitgit.server import create_app


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


@pytest.fixture
def running_app(tmp_path: Path) -> Iterator[tuple[str, Path]]:
    """A real server on a free port, with a temporary data repo holding one habit."""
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
