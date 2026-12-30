from pathlib import Path

from fastapi.testclient import TestClient

from habitgit.server import create_app
from tests.conftest import commit_count

HOST = {"host": "127.0.0.1:8765"}
WRITE = {**HOST, "origin": "http://127.0.0.1:8765", "x-habitgit": "1"}
BODY = {"done": True}


def _client(root: Path) -> TestClient:
    return TestClient(create_app(root), base_url="http://127.0.0.1:8765")


def test_read_habits_and_year(root: Path) -> None:
    client = _client(root)
    assert client.get("/api/habits", headers=HOST).json()[0]["id"] == "reading"
    cells = client.get("/api/habits/reading/year/2026", headers=HOST).json()
    assert len(cells) == 365


def test_write_from_same_origin_commits(root: Path) -> None:
    client = _client(root)
    r = client.put("/api/habits/reading/days/2026-12-30", json=BODY, headers=WRITE)
    assert r.status_code == 200 and r.json() == {"changed": True}
    assert commit_count(root) == 3


def test_cross_origin_write_is_refused(root: Path) -> None:
    client = _client(root)
    evil = {**WRITE, "origin": "https://evil.example"}
    assert (
        client.put("/api/habits/reading/days/2026-12-30", json=BODY, headers=evil).status_code
        == 403
    )
    assert commit_count(root) == 2


def test_write_without_custom_header_is_refused(root: Path) -> None:
    client = _client(root)
    no_header = {k: v for k, v in WRITE.items() if k != "x-habitgit"}
    assert (
        client.put("/api/habits/reading/days/2026-12-30", json=BODY, headers=no_header).status_code
        == 403
    )


def test_dns_rebinding_host_is_refused(root: Path) -> None:
    client = _client(root)
    assert client.get("/api/habits", headers={"host": "evil.example:8765"}).status_code == 403
