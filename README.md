<p align="center">
  <img src="https://raw.githubusercontent.com/Yatin03/habit-todo-tracker/main/docs/logo.svg" alt="Habit &amp; Todo Tracker logo" width="96" height="96">
</p>

<h1 align="center">Habit &amp; Todo Tracker</h1>

<p align="center">
  A simple habit and to-do tracker that keeps your data on your own computer.
</p>

<p align="center">
  <a href="https://github.com/Yatin03/habit-todo-tracker/actions/workflows/ci.yml"><img src="https://github.com/Yatin03/habit-todo-tracker/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="https://github.com/Yatin03/habit-todo-tracker/releases"><img src="https://img.shields.io/github/v/release/Yatin03/habit-todo-tracker" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-0d9488" alt="MIT licence"></a>
  <img src="https://img.shields.io/badge/python-3.11%2B-0d9488" alt="Python 3.11 or newer">
</p>

Your habits and to-dos live in a folder of plain text files that you can open and read.
There is no account and no cloud, and nothing leaves your computer.

![Stats page with the monthly score sheet](https://raw.githubusercontent.com/Yatin03/habit-todo-tracker/main/docs/screenshots/stats-light.png)

## Features

- **Today:** tick habits in one click, see your streaks, and undo mistakes.
- **To-dos:** add one-off tasks. They expire at the end of their day by default. Turn that off and an unfinished task moves to a red Delayed section showing how late it is.
- **Score sheet:** a graph and a day-by-day grid of how many habits you finished.
- **Month:** tick any past day, or print the month as a black and white A4 sheet.
- **Stats:** streaks and 30-day rates, a year heatmap, and views for any month or day.
- **Flexible schedules:** every day, chosen weekdays, or N times a week, with an optional end date.
- **History:** a readable timeline of every change you make.
- **Mac app:** its own window and Dock icon, no terminal needed.
- **Command line:** tick, undo and check your status from a terminal.
- Light and dark themes, a phone layout, and keyboard support.

| Light | Dark |
| --- | --- |
| ![Today in light mode](https://raw.githubusercontent.com/Yatin03/habit-todo-tracker/main/docs/screenshots/today-light.png) | ![Today in dark mode](https://raw.githubusercontent.com/Yatin03/habit-todo-tracker/main/docs/screenshots/today-dark.png) |

## Install

With [Homebrew](https://brew.sh):

```bash
brew tap Yatin03/habit-todo-tracker https://github.com/Yatin03/habit-todo-tracker
brew install Yatin03/habit-todo-tracker/habit-todo
```

Or with Python 3.11+ and [uv](https://docs.astral.sh/uv/):

```bash
uv tool install https://github.com/Yatin03/habit-todo-tracker/releases/download/v0.3.1/habit_todo_tracker-0.3.1-py3-none-any.whl
```

The first time you open it, it creates your data folder, `~/habit-todo-data`.

### As a Mac app

```bash
habit-todo install-app
```

This adds **Habit & Todo Tracker** to the Applications folder in your home folder. Open it
from Spotlight or Finder like any other app. To remove it, move it to the Bin; your data stays.

### In the browser (Mac and Linux)

```bash
habit-todo
```

The dashboard opens at <http://127.0.0.1:8770>.

To try it first with a year of made-up data in a temporary folder:

```bash
habit-todo --demo
```

If port 8770 is taken, choose another one:

```bash
HABIT_TODO_PORT=8771 habit-todo
```

### Upgrading from HabitGit (v0.1)

This app used to be called HabitGit and kept its history in git. Version 0.2 does not use
git. The first run copies your habits, to-dos and history from `~/habitgit-data` to the new
folder. The old folder is left as it was, so you can delete it once you are happy.

```bash
uv tool uninstall habitgit
```

## Command line

```bash
habit-todo tick reading                 # today
habit-todo tick reading --date 2026-12-24
habit-todo undo reading --date 2026-12-24
habit-todo status                       # today, streaks and 30-day rate
```

Set `HABIT_TODO_DATA=/path/to/folder` to keep your data somewhere else.

## Data format

Everything is plain text. To back it up, copy the folder.

```
~/habit-todo-data/
├── habits.yaml          # habit definitions, in display order
├── tasks.yaml           # to-dos, created with the first one
├── log/2026/12.yaml     # ticks for one month
└── activity.log         # what changed and when, oldest first
```

`habits.yaml`:

```yaml
habits:
- id: reading            # made from the name when created; never changes
  name: Reading
  icon: book
  colour: teal
  schedule: {type: weekdays, days: [mon, tue, wed, thu, fri], ends: '2027-06-30'}  # ends is optional
  archived: false
```

`log/2026/12.yaml`:

```yaml
'2026-12-30':
  reading: true
  gym: true
```

Every change adds one line to `activity.log`, which the History page reads:

```
2026-12-30T08:15:02+01:00	habit(reading): done 2026-12-30
2026-12-30T08:16:40+01:00	habit(reading): undo 2026-12-30
2026-12-30T09:02:11+01:00	task: add Call the bank
```

If you tick an earlier day, the file records the day you chose and the log records when
you ticked it.

## How streaks work

- **A day is your local day.** Ticks use the date on your machine when you tick.
- **Daily and weekday habits:** unscheduled days are skipped. They never break a streak.
- **An end date** stops a habit. Later days never break its streak or lower its rate.
- **Today stays open** until it ends, so an unfinished today does not break your streak.
- **N times a week:** weeks run Monday to Sunday. The current week stays open until it
  reaches N. Failing a past week breaks the streak.
- **30-day rate:** completed scheduled days divided by scheduled days in the last 30. Today is
  left out while it is still open. Per-week habits count each week's ticks, capped at N.

## Privacy

The app makes no network calls and has no telemetry, accounts, or sync. The dashboard
listens only on `127.0.0.1` and refuses writes from other websites. Fonts and icons are
bundled.

## Development

```bash
git clone https://github.com/Yatin03/habit-todo-tracker && cd habit-todo-tracker
uv sync --all-groups
uv run ruff check . && uv run ruff format --check . && uv run mypy
uv run playwright install chromium   # once, for the end-to-end test
uv run pytest                        # uses temporary data only

cd web && npm ci && npm run build && npx vitest run
```

`npm run build` writes the dashboard into `src/habit_todo_tracker/static/`. Commit that output
with your source changes. CI fails if the committed build is out of date.

## Known limitations

- One tick per habit per day. No counts such as "3 glasses".
- To-dos are one-off. They cannot repeat, be edited or be deleted yet.
- No import or export, no notifications, no multi-user support, by design.

## Licence

MIT. See [LICENSE](LICENSE).
