import { type KeyboardEvent, useEffect, useState } from "react";
import { api, ApiError, type Dashboard, type HabitView, type MonthData, type YearData } from "../api";
import { colourOf } from "../colours";
import { dateKey, fromKey, longDay, percent, scheduleLabel } from "../format";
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

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "year", label: "Year" },
  { id: "month", label: "Month" },
  { id: "day", label: "Day" },
] as const;
type Tab = (typeof TABS)[number]["id"];

interface Props {
  dashboard: Dashboard;
  onSetDay: (habitId: string, day: string, done: boolean) => void;
}

function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : "Something went wrong. Try again.";
}

export function Stats({ dashboard, onSetDay }: Props) {
  const today = dashboard.today;
  const [tab, setTab] = useState<Tab>("overview");
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [month, setMonth] = useState(Number(today.slice(5, 7)));
  const [day, setDay] = useState(today);
  const [yearData, setYearData] = useState<YearData | null>(null);
  const [monthData, setMonthData] = useState<MonthData | null>(null);
  const [thisMonth, setThisMonth] = useState<MonthData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const active = dashboard.habits.filter((h) => !h.archived);
  const archived = dashboard.habits.filter((h) => h.archived);

  // Reload whenever the dashboard changes, so a tick shows up on every tab.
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

  // Overview always shows the current month's score sheet.
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const data = await api.month(Number(today.slice(0, 4)), Number(today.slice(5, 7)));
        if (live) setThisMonth(data);
      } catch (e) {
        if (live) setError(messageOf(e));
      }
    })();
    return () => {
      live = false;
    };
  }, [today, dashboard]);

  useEffect(() => {
    if (tab !== "month") return;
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
  }, [tab, year, month, dashboard]);

  // Changing the year keeps the chosen day in step, so the Day tab always has its data.
  function goYear(next: number) {
    setYear(next);
    setDay((prev) => {
      const old = fromKey(prev);
      const key = dateKey(new Date(next, old.getMonth(), old.getDate()));
      return key > today ? today : key;
    });
  }

  function pickDay(key: string) {
    if (!key || key > today) return;
    setDay(key);
    setYear(Number(key.slice(0, 4)));
    setMonth(Number(key.slice(5, 7)));
  }

  function shiftDay(delta: number) {
    const next = fromKey(day);
    next.setDate(next.getDate() + delta);
    pickDay(dateKey(next));
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
    const step = keys[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const next = TABS[(index + step + TABS.length) % TABS.length];
    setTab(next.id);
    document.getElementById(`stats-tab-${next.id}`)?.focus();
  }

  const selectedDay = yearData?.year === year ? yearData.days.find((d) => d.day === day) : undefined;
  const now = Number(today.slice(0, 4));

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

      <nav aria-label="Stats views">
        <div role="tablist" aria-label="Stats views" className="flex flex-wrap gap-1 border-b border-stone-200 dark:border-zinc-800">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              id={`stats-tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              aria-controls="stats-panel"
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => onTabKey(e, i)}
              className={`-mb-px rounded-t-lg border-b-2 px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 dark:focus-visible:outline-zinc-100 ${
                tab === t.id
                  ? "border-stone-900 text-stone-900 dark:border-zinc-100 dark:text-zinc-100"
                  : "border-transparent text-stone-600 hover:text-stone-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      <div id="stats-panel" role="tabpanel" aria-labelledby={`stats-tab-${tab}`} className="space-y-6">
        {error && <ErrorBox message={error} />}

        {tab === "overview" && (
          <>
            <div className={CARD}>
              <p className="text-sm text-stone-600 dark:text-zinc-400">Overall, last 30 days</p>
              <p className="mt-1 text-4xl font-semibold tabular-nums">{percent(dashboard.overall_rate_30)}</p>
            </div>

            {thisMonth ? (
              <section aria-labelledby="overview-sheet-heading" className={`${CARD} space-y-4`}>
                <h2 id="overview-sheet-heading" className="font-semibold">
                  Score sheet · {MONTH_NAMES[thisMonth.month - 1]} {thisMonth.year}
                </h2>
                <ScorePanel data={thisMonth} />
              </section>
            ) : (
              <Skeleton label="Loading the score sheet" />
            )}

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
          </>
        )}

        {tab === "year" &&
          (yearData && yearData.year === year ? (
            <Year
              data={yearData}
              habits={dashboard.habits}
              onSetDay={onSetDay}
              onYear={(delta) => goYear(year + delta)}
            />
          ) : (
            <Skeleton label={`Loading ${year}`} />
          ))}

        {tab === "month" && (
          <>
            <div role="group" aria-label="Choose a month" className="flex flex-wrap items-end gap-4">
              <div>
                <p className="mb-1 text-sm font-medium">Year</p>
                <div className="flex items-center gap-2">
                  <button type="button" className={BUTTON_QUIET} onClick={() => goYear(year - 1)}>
                    ← {year - 1}
                  </button>
                  <span className="min-w-12 text-center font-semibold tabular-nums">{year}</span>
                  {year < now && (
                    <button type="button" className={BUTTON_QUIET} onClick={() => goYear(year + 1)}>
                      {year + 1} →
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label htmlFor="stats-month" className="mb-1 block text-sm font-medium">
                  Month
                </label>
                <select id="stats-month" className={INPUT} value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                  {MONTH_NAMES.map((name, i) => (
                    <option key={name} value={i + 1}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {monthData && monthData.year === year && monthData.month === month ? (
              <section aria-labelledby="sheet-heading" className={`${CARD} space-y-4`}>
                <h2 id="sheet-heading" className="font-semibold">
                  Score sheet · {MONTH_NAMES[month - 1]} {year}
                </h2>
                <ScorePanel data={monthData} />
              </section>
            ) : (
              <Skeleton label="Loading the score sheet" />
            )}
          </>
        )}

        {tab === "day" && (
          <>
            <div role="group" aria-label="Choose a day" className="flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="stats-day" className="mb-1 block text-sm font-medium">
                  Day
                </label>
                <input
                  id="stats-day"
                  type="date"
                  className={INPUT}
                  value={day}
                  max={today}
                  onChange={(e) => pickDay(e.target.value)}
                />
              </div>
              <button type="button" className={BUTTON_QUIET} onClick={() => shiftDay(-1)}>
                ← Previous day
              </button>
              <button type="button" className={BUTTON_QUIET} onClick={() => shiftDay(1)} disabled={day >= today}>
                Next day →
              </button>
              {day !== today && (
                <button type="button" className={BUTTON_QUIET} onClick={() => pickDay(today)}>
                  Today
                </button>
              )}
            </div>
            <p className="text-sm text-stone-600 dark:text-zinc-400">{longDay(day)}</p>
            {selectedDay && yearData ? (
              <section aria-labelledby="stats-day-heading" className={`${CARD} space-y-3`}>
                <h2 id="stats-day-heading" className="sr-only">
                  Ticks for {longDay(day)}
                </h2>
                <DayPanel day={selectedDay} today={yearData.today} habits={active} onSetDay={onSetDay} />
              </section>
            ) : (
              <Skeleton label="Loading that day" />
            )}
          </>
        )}
      </div>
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
