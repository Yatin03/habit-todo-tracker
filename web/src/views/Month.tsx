import type { HeatState, MonthData, MonthRow } from "../api";
import { colourOf } from "../colours";
import { HabitIcon } from "../icons";
import { BUTTON_QUIET, CARD } from "../ui";

interface Props {
  data: MonthData;
  onToggle: (habitId: string, day: string, done: boolean) => void;
  onMonth: (delta: number) => void;
}

const STATE_TEXT: Record<HeatState, string> = {
  done: "Done",
  missed: "Not done",
  skipped: "Not scheduled",
  open: "Not yet",
  future: "Upcoming",
  neutral: "Not done",
};

export function MonthView({ data, onToggle, onMonth }: Props) {
  const label = new Date(data.year, data.month - 1, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
  const total = data.totals.reduce((sum, n) => sum + n, 0);

  return (
    <section aria-labelledby="month-heading" className="space-y-6">
      <div className="no-print flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="month-heading" className="text-2xl font-semibold tracking-tight">
            {label}
          </h1>
          <p className="text-sm text-stone-600 dark:text-zinc-400">
            Press a habit to mark it done or not done. {total} ticks this month.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={BUTTON_QUIET} onClick={() => onMonth(-1)}>
            ← Previous
          </button>
          <button type="button" className={BUTTON_QUIET} onClick={() => onMonth(1)}>
            Next →
          </button>
          <button type="button" className={BUTTON_QUIET} onClick={() => window.print()}>
            Print
          </button>
        </div>
      </div>

      {data.habits.length === 0 ? (
        <div className={`${CARD} text-stone-600 dark:text-zinc-400`}>
          Add a habit in Manage to see it here.
        </div>
      ) : (
        <article className={`${CARD} print-sheet`}>
          <p className="mb-4 hidden text-sm print:block">
            Name: ______________________________ &nbsp;&nbsp; Month: {label}
          </p>
          <ol className="divide-y divide-stone-200 dark:divide-zinc-800" aria-label={`Days in ${label}`}>
            {data.days.map((day, i) => (
              <DayItem key={day} day={day} index={i} data={data} onToggle={onToggle} />
            ))}
          </ol>
          <ScoreGraph totals={data.totals} max={data.habits.length} />
        </article>
      )}
    </section>
  );
}

function DayItem({
  day,
  index,
  data,
  onToggle,
}: {
  day: string;
  index: number;
  data: MonthData;
  onToggle: Props["onToggle"];
}) {
  const date = new Date(`${day}T00:00:00`);
  const isToday = day === data.today;
  const heading = date.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" });
  const done = data.totals[index];
  return (
    <li aria-current={isToday ? "date" : undefined} className="py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">
          {heading}
          {isToday && <span className="ml-2 rounded-full bg-stone-900 px-2 py-0.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900">Today</span>}
        </h2>
        <p className="text-sm text-stone-600 dark:text-zinc-400">
          {done} of {data.habits.length} done
        </p>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {data.habits.map((habit) => (
          <li key={habit.id}>
            <HabitButton habit={habit} index={index} day={day} onToggle={onToggle} />
          </li>
        ))}
      </ul>
    </li>
  );
}

function HabitButton({
  habit,
  index,
  day,
  onToggle,
}: {
  habit: MonthRow;
  index: number;
  day: string;
  onToggle: Props["onToggle"];
}) {
  const state = habit.states[index];
  const colour = colourOf(habit.colour);
  const done = state === "done";
  const upcoming = state === "future";
  const text = STATE_TEXT[state];
  return (
    <button
      type="button"
      data-day={day}
      aria-pressed={done}
      disabled={upcoming}
      onClick={() => onToggle(habit.id, day, !done)}
      aria-label={`${habit.name}: ${text}. ${done ? "Press to mark not done" : "Press to mark done"}`}
      className={`flex w-full items-center justify-between gap-3 rounded-xl border-2 px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 disabled:opacity-50 dark:focus-visible:outline-zinc-100 ${
        done
          ? `month-done ${colour.fill.replace("fill-", "bg-")} border-transparent text-white`
          : "border-stone-300 hover:bg-stone-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
      }`}
    >
      <span className="flex min-w-0 items-center gap-2">
        <HabitIcon name={habit.icon} className="size-4 shrink-0" />
        <span className="truncate font-medium">{habit.name}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2 text-sm">
        {done && <span aria-hidden="true">✓</span>}
        {text}
      </span>
    </button>
  );
}

function ScoreGraph({ totals, max }: { totals: number[]; max: number }) {
  const width = 600;
  const height = 120;
  const pad = 22;
  const top = Math.max(max, 1);
  const x = (i: number) => pad + (i / Math.max(totals.length - 1, 1)) * (width - pad * 2);
  const y = (n: number) => height - pad - (n / top) * (height - pad * 2);
  const points = totals.map((n, i) => `${x(i)},${y(n)}`).join(" ");
  const peak = Math.max(...totals, 0);
  const peakDay = totals.indexOf(peak) + 1;

  return (
    <figure className="mt-6 max-w-2xl">
      <figcaption className="mb-2 text-sm font-semibold">Score graph: habits done each day</figcaption>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Habits done per day. Best day: day ${peakDay} with ${peak} of ${top}.`}
        className="h-auto w-full"
      >
        <line x1={pad} y1={y(0)} x2={width - pad} y2={y(0)} className="stroke-stone-400 dark:stroke-zinc-500" />
        <line x1={pad} y1={y(top)} x2={width - pad} y2={y(top)} strokeDasharray="3 3" className="stroke-stone-300 dark:stroke-zinc-700" />
        <text x={2} y={y(top) + 4} className="fill-stone-500 text-[10px] dark:fill-zinc-400">
          {top}
        </text>
        <text x={6} y={y(0) + 4} className="fill-stone-500 text-[10px] dark:fill-zinc-400">
          0
        </text>
        <text x={width - pad} y={height - 4} textAnchor="end" className="fill-stone-500 text-[10px] dark:fill-zinc-400">
          Days
        </text>
        <polyline points={points} fill="none" strokeWidth={2} strokeLinejoin="round" className="stroke-teal-600 dark:stroke-teal-400" />
        {totals.map((n, i) => (
          <circle key={i} cx={x(i)} cy={y(n)} r={2.5} className="fill-teal-600 dark:fill-teal-400" />
        ))}
      </svg>
    </figure>
  );
}
