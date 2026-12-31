from datetime import date

from habit_todo_tracker import store
from habit_todo_tracker.core import completion_rate_30, current_streak
from habit_todo_tracker.demo import seed_demo


def test_demo_seeds_a_year(tmp_path) -> None:  # type: ignore[no-untyped-def]
    root = tmp_path / "demo"
    today = date(2026, 12, 30)
    seed_demo(root, today=today)
    habits = store.load_habits(root)
    assert [h.id for h in habits] == ["reading", "drink-water", "gym", "side-project", "meditate"]
    assert [h.archived for h in habits][-1] is True
    done = store.all_done(root)
    # Every seeded tick must belong to a real habit id, or it would be silently orphaned.
    assert set(done) == {h.id for h in habits}
    assert all(len(days) > 20 for days in done.values())
    assert len(done["reading"]) > 200
    # Derived stats must be sensible for the demo, not zero or impossible.
    gym = next(h for h in habits if h.id == "gym")
    assert 0 < (completion_rate_30(gym.schedule, done["gym"], today) or 0) <= 1
    assert current_streak(habits[0].schedule, done["reading"], today) >= 0
    assert store.history(root)[0].subject == "demo: ticks for 2026-12"
