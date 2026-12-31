<p align="center">
  <img src="https://raw.githubusercontent.com/Yatin03/habitgit/main/docs/logo.svg" alt="HabitGit logo" width="96" height="96">
</p>

<h1 align="center">HabitGit</h1>

<p align="center">
  A local-first habit tracker where every tick is a git commit.
</p>

<p align="center">
  <a href="https://github.com/Yatin03/habitgit/actions/workflows/ci.yml"><img src="https://github.com/Yatin03/habitgit/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="https://github.com/Yatin03/habitgit/releases"><img src="https://img.shields.io/github/v/release/Yatin03/habitgit" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-0d9488" alt="MIT licence"></a>
  <img src="https://img.shields.io/badge/python-3.11%2B-0d9488" alt="Python 3.11 or newer">
</p>

Your habits live in a plain folder of YAML files, inside a git repo that you own.
There is no account and no cloud, and nothing leaves your machine.

![Stats page with the monthly score sheet](https://raw.githubusercontent.com/Yatin03/habitgit/main/docs/screenshots/stats-light.png)

## Features

- **Today:** tick habits in one click, see your streaks, and undo mistakes.
- **To-dos:** add one-off tasks. They expire at the end of their day by default. Turn that off and an unfinished task moves to a red Delayed section showing how late it is.
- **Score sheet:** a graph and a day-by-day grid of how many habits you finished.
- **Month:** tick any past day, or print the month as a black and white A4 sheet.
- **Stats:** streaks and 30-day rates, a year heatmap, and views for any month or day.
- **Flexible schedules:** every day, chosen weekdays, or N times a week, with an optional end date.
- **History:** a readable timeline of the commits behind your data.
- **Command line:** tick, undo and check your status from a terminal.
- Light and dark themes, a phone layout, and keyboard support.

| Light | Dark |
| --- | --- |
| ![Today in light mode](https://raw.githubusercontent.com/Yatin03/habitgit/main/docs/screenshots/today-light.png) | ![Today in dark mode](https://raw.githubusercontent.com/Yatin03/habitgit/main/docs/screenshots/today-dark.png) |

## Install

You need Python 3.11+, [uv](https://docs.astral.sh/uv/) and git.

```bash
uv tool install git+https://github.com/Yatin03/habitgit@v0.1.0
habitgit
```

The dashboard opens at <http://127.0.0.1:8770>. The first run creates `~/habitgit-data`,
a private git repo with no remote. You do not need Node.

To try it first with a year of made-up data in a temporary folder:

```bash
habitgit --demo
```

If port 8770 is taken, choose another one:

```bash
HABITGIT_PORT=8771 habitgit
```

## Command line

```bash
habitgit tick reading                 # today
habitgit tick reading --date 2026-12-24
habitgit undo reading --date 2026-12-24
habitgit status                       # today, streaks and 30-day rate
```

Set `HABITGIT_DATA=/path/to/folder` to use a different data repo.

## Data format

Files are the source of truth. Git is the history.

```
~/habitgit-data/
├── habits.yaml          # habit definitions, in display order
├── tasks.yaml           # to-dos, created with the first one
└── log/2026/12.yaml     # ticks for one month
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

Every change is one commit touching one file, with a message like:

```
habit(reading): done 2026-12-30
habit(reading): undo 2026-12-30
habits: add gym
task: add Call the bank
```

Undo is a new commit. History is never rewritten. A backdated tick records the chosen
date in the file, and the commit keeps its real time.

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

HabitGit makes no network calls and has no telemetry, accounts, or sync. The dashboard
listens only on `127.0.0.1` and refuses writes from other websites. Fonts and icons are
bundled. Your data repo has no remote, and HabitGit never pushes.

## Development

```bash
git clone https://github.com/Yatin03/habitgit && cd habitgit
uv sync --all-groups
uv run ruff check . && uv run ruff format --check . && uv run mypy
uv run playwright install chromium   # once, for the end-to-end test
uv run pytest                        # uses temporary data repos only

cd web && npm ci && npm run build && npx vitest run
```

`npm run build` writes the dashboard into `src/habitgit/static/`. Commit that output
with your source changes. CI fails if the committed build is out of date.

## Known limitations (v0.1)

- One tick per habit per day. No counts such as "3 glasses".
- A tick commits the whole month file, so your own uncommitted edits to that file are committed too.
- Commits use your git identity. If none is set, ticks fail with the git error.
- To-dos are one-off. They cannot repeat, be edited or be deleted yet.
- No import or export, no notifications, no multi-user support, by design.

## Licence

MIT. See [LICENSE](LICENSE).
