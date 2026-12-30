"""Command line: `habitgit` opens the dashboard; tick, undo and status work in the terminal."""

from __future__ import annotations

import webbrowser
from datetime import date

import typer
import uvicorn

from habitgit import store
from habitgit.server import PORT, create_app

app = typer.Typer(
    add_completion=False,
    no_args_is_help=False,
    invoke_without_command=True,
    help="HabitGit: every habit tick is a git commit in your private data repo.",
)


def _day(value: str | None) -> date:
    return date.fromisoformat(value) if value else date.today()


def _change(habit: str, day: str | None, done: bool) -> None:
    try:
        changed = store.set_done(store.data_dir(), habit, _day(day), done)
    except store.StoreError as exc:
        typer.echo(f"error: {exc}", err=True)
        raise typer.Exit(1) from exc
    verb = "done" if done else "undone"
    typer.echo(f"{habit} {verb} {_day(day)}" if changed else f"{habit} already {verb}")


@app.callback()
def main(ctx: typer.Context) -> None:
    """Open the dashboard when no subcommand is given."""
    if ctx.invoked_subcommand is not None:
        return
    url = f"http://127.0.0.1:{PORT}/"
    typer.echo(f"HabitGit dashboard at {url}  (Ctrl+C to stop)")
    webbrowser.open(url)
    uvicorn.run(create_app(store.data_dir()), host="127.0.0.1", port=PORT, log_level="warning")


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
    """Show today's habits and whether each is done."""
    root = store.data_dir()
    today = date.today()
    for habit_id in store.habit_ids(root):
        done = today in store.done_days(root, habit_id, today.year)
        typer.echo(f"[{'x' if done else ' '}] {habit_id}")
