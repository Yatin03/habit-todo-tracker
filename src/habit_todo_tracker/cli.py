"""Command line: `habit-todo` opens the dashboard; tick, undo and status work in the terminal."""

from __future__ import annotations

import shutil
import socket
import sys
import tempfile
import webbrowser
from datetime import date
from pathlib import Path

import typer
import uvicorn

from habit_todo_tracker import mac, store
from habit_todo_tracker.core import completion_rate_30, current_streak, local_today
from habit_todo_tracker.demo import seed_demo
from habit_todo_tracker.server import PORT, create_app

app = typer.Typer(
    add_completion=False,
    no_args_is_help=False,
    invoke_without_command=True,
    help="Habit & Todo Tracker: habits and to-dos, kept in plain files on your own computer.",
)


def _day(value: str | None) -> date:
    return date.fromisoformat(value) if value else local_today()


def _open_data() -> Path:
    """The data folder, set up on first use."""
    root = store.data_dir()
    old = store.old_data_dir()
    result = store.init_data(root, old)
    if result == "created":
        typer.echo(f"Created your data folder: {root}")
    elif result == "imported":
        typer.echo(f"Copied your HabitGit data from {old} to {root}. The old folder is unchanged.")
    return root


def _change(habit: str, day: str | None, done: bool) -> None:
    try:
        target = _day(day)
        changed = store.set_done(_open_data(), habit, target, done)
    except (store.StoreError, ValueError) as exc:
        typer.echo(f"error: {exc}", err=True)
        raise typer.Exit(1) from exc
    verb = "done" if done else "undone"
    typer.echo(f"{habit} {verb} {target}" if changed else f"{habit} already {verb} {target}")


def _serve(root: Path) -> None:
    with socket.socket() as probe:
        try:
            probe.bind(("127.0.0.1", PORT))
        except OSError as exc:
            typer.echo(
                f"port {PORT} is busy; stop the other Habit & Todo Tracker or app using it",
                err=True,
            )
            raise typer.Exit(1) from exc
    url = f"http://127.0.0.1:{PORT}/"
    typer.echo(f"Habit & Todo Tracker dashboard at {url}  (Ctrl+C to stop)")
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
        temp = Path(tempfile.mkdtemp(prefix="habit-todo-demo-"))
        try:
            typer.echo(f"Making a year of made-up data in {temp}")
            seed_demo(temp / "habit-todo-data")
            _serve(temp / "habit-todo-data")
        finally:
            shutil.rmtree(temp, ignore_errors=True)
        return
    _serve(_open_data())


@app.command()
def init() -> None:
    """Create the data folder."""
    typer.echo(f"data folder ready: {_open_data()}")


@app.command("install-app")
def install_app() -> None:
    """Mac only: add the app to your Applications folder, so it opens like any other app."""
    if sys.platform != "darwin":
        typer.echo("error: the app is for Mac only; run `habit-todo` instead", err=True)
        raise typer.Exit(1)
    try:
        path = mac.install(Path.home() / "Applications")
    except (store.StoreError, OSError) as exc:
        typer.echo(f"error: {exc}", err=True)
        raise typer.Exit(1) from exc
    typer.echo(f"Installed {path}\nOpen it from Spotlight: press Cmd+Space and type Habit.")


@app.command()
def tick(habit: str, date_: str | None = typer.Option(None, "--date", help="YYYY-MM-DD")) -> None:
    """Mark a habit done on a day (default: today)."""
    _change(habit, date_, True)


@app.command()
def undo(habit: str, date_: str | None = typer.Option(None, "--date", help="YYYY-MM-DD")) -> None:
    """Mark a habit not done on a day."""
    _change(habit, date_, False)


@app.command()
def status() -> None:
    """Show each active habit: done today, current streak and 30-day rate."""
    root = _open_data()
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
