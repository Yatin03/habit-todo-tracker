import { useEffect, useState } from "react";
import {
  api,
  ApiError,
  type Dashboard,
  type HabitView,
  type MonthData,
  type YearData,
} from "../api";
import { colourOf } from "../colours";
import { percent, scheduleLabel } from "../format";
import { HabitIcon } from "../icons";
import { ScorePanel } from "../ScoreSheet";
import { BUTTON_QUIET, CARD, ErrorBox, INPUT, Skeleton } from "../ui";
import { DayPanel, Year } from "./Year";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

interface Props {
  dashboard: Dashboard;
  onSetDay: (habitId: string, day: string, done: boolean) => void;
}

function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : "Something went wrong. Try again.";
}

export function Stats({ dashboard, onSetDay }: Props) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1); // 0 means the whole year
  const [day, setDay] = useState<string | null>(null);
  const [yearData, setYearData] = useState<YearData | null>(null);
  const [monthData, setMonthData] = useState<MonthData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const active = dashboard.habits.filter((h) => !h.archived);
  const archived = dashboard.habits.filter((h) => h.archived);

  // Reload the filtered data whenever the dashboard changes, so a tick shows up here too.
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const data = await api.year(year);
        if (live) setYearData(data);
      } catch (e) {
        if (live) setError(messageOf(e));
      }
    })();
    return () => {
      live = false;
    };
  }, [year, dashboard]);

  useEffect(() => {
    if (month === 0) {
      setMonthData(null);
      return;
    }
    let live = true;
    void (async () => {
      try {
        const data = await api.month(year, month);
        if (live) setMonthData(data);
      } catch (e) {
        if (live) setError(messageOf(e));
      }
    })();
    return () => {
      live = false;
    };
  }, [year, month, dashboard]);

  function moveTo(nextYear: number, nextMonth: number) {
    setYear(nextYear);
    setMonth(nextMonth);
    setDay(null);
  }

  function pickDay(value: string) {
    if (!value) {
      setDay(null);
      return;
    }
    setDay(value);
    setYear(Number(value.slice(0, 4)));
    setMonth(Number(value.slice(5, 7)));
  }

  const selectedDay = day && yearData?.year === year ? yearData.days.find((d) => d.day === day) : undefined;

  return (
    <section aria-labelledby="stats-heading" className="space-y-6">
      <div>
        <h1 id="stats-heading" className="text-2xl font-semibold tracking-tight">
          Stats
        </h1>
        <p className="text-sm text-stone-600 dark:text-zinc-400">
          Streaks count unscheduled days as neutral. Today stays open until it ends.
        </p>
      </div>

      <div className={CARD}>
        <p className="text-sm text-stone-600 dark:text-zinc-400">Overall, last 30 days</p>
        <p className="mt-1 text-4xl font-semibold tabular-nums">{percent(dashboard.overall_rate_30)}</p>
      </div>

      {active.length === 0 ? (
        <p className="text-stone-600 dark:text-zinc-400">Add a habit in Manage to see its stats here.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {active.map((h) => (
            <li key={h.id}>
              <StatCard habit={h} />
            </li>
          ))}
        </ul>
      )}

      {archived.length > 0 && (
        <details className={CARD}>
          <summary className="cursor-pointer font-medium">Archived ({archived.length})</summary>
          <ul className="mt-4 space-y-3">
            {archived.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{h.name}</span>
                <span className="text-stone-600 dark:text-zinc-400">
                  Longest streak {h.longest_streak} · {percent(h.rate_30)} in the last 30 days
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div role="group" aria-label="Filter by year, month and day" className="flex flex-wrap items-end gap-4">
        <div>
          <p className="mb-1 text-sm font-medium">Year</p>
          <div className="flex items-center gap-2">
            <button type="button" className={BUTTON_QUIET} onClick={() => moveTo(year - 1, month)}>
              ← {year - 1}
            </button>
            <span className="min-w-12 text-center font-semibold tabular-nums">{year}</span>
            {year < now.getFullYear() && (
              <button type="button" className={BUTTON_QUIET} onClick={() => moveTo(year + 1, month)}>
                {year + 1} →
              </button>
            )}
          </div>
        </div>
        <div>
          <label htmlFor="stats-month" className="mb-1 block text-sm font-medium">
            Month
          </label>
          <select
            id="stats-month"
            className={INPUT}
            value={month}
            onChange={(e) => moveTo(year, Number(e.target.value))}
          >
            <option value={0}>Whole year</option>
            {MONTH_NAMES.map((name, i) => (
              <option key={name} value={i + 1}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="stats-day" className="mb-1 block text-sm font-medium">
            Day
          </label>
          <div className="flex items-center gap-2">
            <input
              id="stats-day"
              type="date"
              className={INPUT}
              value={day ?? ""}
              onChange={(e) => pickDay(e.target.value)}
            />
            {day && (
              <button type="button" className={BUTTON_QUIET} onClick={() => setDay(null)}>
                Clear day
              </button>
            )}
          </div>
        </div>
      </div>

      {error && <ErrorBox message={error} />}

      {month !== 0 &&
        (monthData && monthData.year === year && monthData.month === month ? (
          <section aria-labelledby="sheet-heading" className={`${CARD} space-y-4`}>
            <h2 id="sheet-heading" className="font-semibold">
              Score sheet · {MONTH_NAMES[month - 1]} {year}
            </h2>
            <ScorePanel data={monthData} />
          </section>
        ) : (
          <Skeleton label="Loading the score sheet" />
        ))}

      {day && selectedDay && yearData && (
        <section aria-labelledby="stats-day-heading" className={`${CARD} space-y-3`}>
          <h2 id="stats-day-heading" className="font-semibold">
            Tick a day
          </h2>
          <DayPanel day={selectedDay} today={yearData.today} habits={active} onSetDay={onSetDay} />
        </section>
      )}

      {yearData && yearData.year === year ? (
        <Year
          data={yearData}
          habits={dashboard.habits}
          onSetDay={onSetDay}
          onYear={(delta) => moveTo(year + delta, month)}
        />
      ) : (
        <Skeleton label={`Loading ${year}`} />
      )}
    </section>
  );
}

function StatCard({ habit }: { habit: HabitView }) {
  const colour = colourOf(habit.colour);
  const rate = habit.rate_30;
  const unit = habit.schedule.type === "per_week" ? "weeks" : "days";
  return (
    <article className={`${CARD} space-y-4`} aria-labelledby={`stat-${habit.id}`}>
      <header className="flex items-center gap-3">
        <span className={`grid size-9 place-items-center rounded-lg ${colour.soft}`}>
          <HabitIcon name={habit.icon} className="size-4" />
        </span>
        <div className="min-w-0">
          <h2 id={`stat-${habit.id}`} className="truncate font-semibold">
            {habit.name}
          </h2>
          <p className="text-xs text-stone-600 dark:text-zinc-400">{scheduleLabel(habit.schedule)}</p>
        </div>
      </header>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-stone-600 dark:text-zinc-400">Current streak</dt>
          <dd className="text-2xl font-semibold tabular-nums">
            {habit.current_streak} <span className="text-sm font-normal">{unit}</span>
          </dd>
        </div>
        <div>
          <dt className="text-stone-600 dark:text-zinc-400">Longest streak</dt>
          <dd className="text-2xl font-semibold tabular-nums">
            {habit.longest_streak} <span className="text-sm font-normal">{unit}</span>
          </dd>
        </div>
      </dl>
      <div>
        <div className="flex justify-between text-sm">
          <span className="text-stone-600 dark:text-zinc-400">Last 30 days</span>
          <span className="font-medium tabular-nums">{percent(rate)}</span>
        </div>
        <div
          role="progressbar"
          aria-label={`${habit.name} completion, last 30 days`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={rate === null ? 0 : Math.round(rate * 100)}
          className="mt-2 h-2.5 overflow-hidden rounded-full bg-stone-200 dark:bg-zinc-800"
        >
          <div
            className={`h-full rounded-full ${colour.fill.replace("fill-", "bg-")}`}
            style={{ width: `${Math.round((rate ?? 0) * 100)}%` }}
          />
        </div>
      </div>
    </article>
  );
}
