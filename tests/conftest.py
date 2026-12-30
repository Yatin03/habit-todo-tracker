import os
from collections.abc import Iterator
from pathlib import Path

import pytest
import yaml

from habitgit import store

# Tests must not depend on the developer's global git config.
os.environ.setdefault("GIT_AUTHOR_NAME", "Test")
os.environ.setdefault("GIT_AUTHOR_EMAIL", "test@example.invalid")
os.environ.setdefault("GIT_COMMITTER_NAME", "Test")
os.environ.setdefault("GIT_COMMITTER_EMAIL", "test@example.invalid")


@pytest.fixture
def root(tmp_path: Path) -> Iterator[Path]:
    """A temporary data repo with one habit, 'reading'. Never touches ~/habitgit-data."""
    data = tmp_path / "habitgit-data"
    store.init_repo(data)
    (data / "habits.yaml").write_text(
        yaml.safe_dump({"habits": [{"id": "reading", "name": "Reading"}]}, sort_keys=False)
    )
    store._git(data, "commit", "-q", "-m", "add reading", "--only", "--", "habits.yaml")
    yield data


def commit_count(root: Path) -> int:
    return int(store._git(root, "rev-list", "--count", "HEAD").strip())
