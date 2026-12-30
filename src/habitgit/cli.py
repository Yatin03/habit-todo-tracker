"""Command line: `habitgit` opens the dashboard; tick, undo and status work in the terminal."""

from __future__ import annotations

import shutil
import socket
import tempfile
import webbrowser
from datetime import date
from pathlib import Path

import typer
import uvicorn

from habitgit import store
from habitgit.core import completion_rate_30, current_streak, local_today
from habitgit.demo import seed_demo
from habitgit.server import PORT, create_app

app = typer.Typer(
    add_completion=False,
    no_args_is_help=False,
    invoke_without_command=True,
    help="HabitGit: every habit tick is a git commit in your private data repo.",
)


def _day(value: str | None) -> date:
    return date.fromisoformat(value) if value else local_today()


def _change(habit: str, day: str | None, done: bool) -> None:
    try:
        target = _day(day)
        changed = store.set_done(store.data_dir(), habit, target, done)
    except (store.StoreError, ValueError) as exc:
        typer.echo(f"error: {exc}", err=True)
        raise typer.Exit(1) from exc
    verb = "done" if done else "undone"
    typer.echo(f"{habit} {verb} {target}" if changed else f"{habit} already {verb} {target}")


def _serve(root: Path) -> None:
    # First run: create the private data repo so the dashboard has somewhere to store ticks.
    if not (root / ".git").exists():
        store.init_repo(root)
        typer.echo(f"Created your data folder: {root}")
    with socket.socket() as probe:
        try:
            probe.bind(("127.0.0.1", PORT))
        except OSError as exc:
            typer.echo(f"port {PORT} is busy; stop the other HabitGit or app using it", err=True)
            raise typer.Exit(1) from exc
    url = f"http://127.0.0.1:{PORT}/"
    typer.echo(f"HabitGit dashboard at {url}  (Ctrl+C to stop)")
    webbrowser.open(url)
    uvicorn.run(create_app(root), host="127.0.0.1", port=PORT, log_level="warning")


@app.callback()
def main(
    ctx: typer.Context,
    demo: bool = typer.Option(False, "--demo", help="Open the dashboard on a year of fake data."),
) -> None:
    """Open the dashboard when no subcommand is given."""
    if ctx.invoked_subcommand is not None:
        return
    if demo:
        temp = Path(tempfile.mkdtemp(prefix="habitgit-demo-"))
        try:
            typer.echo(f"Making a year of made-up data in {temp}")
            seed_demo(temp / "habitgit-data")
            _serve(temp / "habitgit-data")
        finally:
            shutil.rmtree(temp, ignore_errors=True)
        return
    _serve(store.data_dir())


@app.command()
def init() -> None:
    """Create the private data repo (no remote is added)."""
    store.init_repo(store.data_dir())
    typer.echo(f"data repo ready: {store.data_dir()}")


@app.command()
def tick(habit: str, date_: str | None = typer.Option(None, "--date", help="YYYY-MM-DD")) -> None:
    """Mark a habit done on a day (default: today). One tick is one commit."""
    _change(habit, date_, True)


@app.command()
def undo(habit: str, date_: str | None = typer.Option(None, "--date", help="YYYY-MM-DD")) -> None:
    """Mark a habit not done on a day. Recorded as a new commit."""
    _change(habit, date_, False)


@app.command()
def status() -> None:
    """Show each active habit: done today, current streak and 30-day rate."""
    root = store.data_dir()
    today = local_today()
    done = store.all_done(root)
    for habit in store.load_habits(root):
        if habit.archived:
            continue
        days = done.get(habit.id, set())
        mark = "x" if today in days else " "
        rate = completion_rate_30(habit.schedule, days, today)
        rate_text = "no data" if rate is None else f"{rate:.0%}"
        streak = current_streak(habit.schedule, days, today)
        typer.echo(f"[{mark}] {habit.name:<16} streak {streak:>3}  30-day {rate_text}")
