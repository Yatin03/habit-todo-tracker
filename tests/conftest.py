import os
from collections.abc import Iterator
from pathlib import Path

import pytest

from habitgit import store
from habitgit.core import Schedule

# Tests must not depend on the developer's global git config.
os.environ.setdefault("GIT_AUTHOR_NAME", "Test")
os.environ.setdefault("GIT_AUTHOR_EMAIL", "test@example.invalid")
os.environ.setdefault("GIT_COMMITTER_NAME", "Test")
os.environ.setdefault("GIT_COMMITTER_EMAIL", "test@example.invalid")


@pytest.fixture
def root(tmp_path: Path) -> Iterator[Path]:
    """A temporary data repo with one daily habit, 'reading'. Never touches real data."""
    data = tmp_path / "habitgit-data"
    store.init_repo(data)
    store.add_habit(data, "Reading", "book", "teal", Schedule("daily"))
    yield data


def commit_count(root: Path) -> int:
    return int(store._git(root, "rev-list", "--count", "HEAD").strip())
