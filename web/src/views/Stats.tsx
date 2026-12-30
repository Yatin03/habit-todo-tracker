import type { Dashboard, HabitView } from "../api";
import { colourOf } from "../colours";
import { percent, scheduleLabel } from "../format";
import { HabitIcon } from "../icons";
import { CARD } from "../ui";

export function Stats({ dashboard }: { dashboard: Dashboard }) {
  const active = dashboard.habits.filter((h) => !h.archived);
  const archived = dashboard.habits.filter((h) => h.archived);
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
