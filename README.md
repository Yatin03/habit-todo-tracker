# HabitGit

**A habit tracker where every tick is a git commit.** Your history lives in a plain
folder of YAML files, in a git repo you own. Nothing leaves your machine.

![Year heatmap](docs/screenshots/year-light.png)

- **Today:** one-click habit rows with your current streak and undo, plus daily to-dos. A to-do you did not finish on its day moves to a red Delayed section at the bottom, with the days it is late.
- **Year heatmap:** overall or per habit. Hover for details, click a day to edit it.
- **Month:** a day-by-day list of habits, with done counts, daily totals and a score graph. Press a habit to tick it.
- **Print:** the Month page prints as a black and white A4 sheet for paper tracking.
- **Stats:** current streak, longest streak and 30-day completion rate.
- **Manage:** add, edit, reorder and archive habits, with icon, colour and schedule.
- **History:** a readable timeline of the commits behind your data.
- Light and dark themes, works on a phone, keyboard-first, reduced motion respected.

## Install

You need Python 3.11+, [uv](https://docs.astral.sh/uv/), and git.

```bash
git clone <this repo> habitgit && cd habitgit
uv tool install .
habitgit init          # creates ~/habitgit-data as a private git repo (no remote)
habitgit              # opens the dashboard at http://127.0.0.1:8770
HABITGIT_PORT=8771 habitgit   # use another port if 8770 is taken
```

Try it with a year of made-up data in a temporary folder (deleted when you quit):

```bash
habitgit --demo
```

The built dashboard ships inside the Python package, so you do not need Node to run it.

## Use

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
└── log/2026/12.yaml     # ticks for one month
```

`habits.yaml`:

```yaml
habits:
- id: reading            # made from the name when created; never changes
  name: Reading
  icon: book
  colour: teal
  schedule: {type: weekdays, days: [mon, tue, wed, thu, fri]}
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
```

Undo is a new commit. History is never rewritten. A backdated tick records the chosen
date in the file, and the commit keeps its real time.

## How streaks work

- **A day is your local day.** Ticks use the date on your machine when you tick.
- **Daily and weekday habits:** unscheduled days are skipped. They never break a streak.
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
