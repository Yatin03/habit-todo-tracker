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
  ended: "Ended",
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
          <div className="flex flex-col gap-8 md:flex-row md:items-start print:flex-row print:gap-6">
            <ScoreGraph data={data} />
            <ScoreSheet data={data} />
          </div>
          <ol
            className="mt-8 divide-y divide-stone-200 print:hidden dark:divide-zinc-800"
            aria-label={`Days in ${label}`}
          >
            {data.days.map((day, i) => (
              <DayItem key={day} day={day} index={i} data={data} onToggle={onToggle} />
            ))}
          </ol>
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
  const upcoming = state === "future" || state === "ended";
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

/** The line graph: habits done each day, up to today, with a marker on the best day. */
function ScoreGraph({ data }: { data: MonthData }) {
  const top = Math.max(data.habits.length, 1);
  const width = 320;
  const height = 210;
  const padL = 26;
  const padR = 12;
  const padT = 18;
  const padB = 26;
  const count = data.days.length;
  const x = (i: number) => padL + (i / Math.max(count - 1, 1)) * (width - padL - padR);
  const y = (n: number) => height - padB - (n / top) * (height - padT - padB);
  const plotted = data.days.flatMap((day, i) => (day <= data.today ? [{ i, n: data.totals[i] }] : []));
  const peak = plotted.reduce((best, p) => (p.n > best.n ? p : best), { i: 0, n: -1 });
  const hasPeak = peak.n > 0;
  const points = plotted.map(({ i, n }) => `${x(i)},${y(n)}`).join(" ");
  const rows = Array.from({ length: top + 1 }, (_, k) => k);
  const dayTicks = data.days.flatMap((_, i) => (i === 0 || (i + 1) % 5 === 0 ? [i] : []));

  return (
    <figure className="w-full max-w-sm shrink-0 md:w-72">
      <figcaption className="mb-2">
        <span className="block text-sm text-stone-600 dark:text-zinc-400">Daily habits</span>
        <span className="block text-lg font-bold tracking-tight">Score graph</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={
          hasPeak
            ? `Habits done per day. Best day: day ${peak.i + 1} with ${peak.n} of ${top}.`
            : "Habits done per day. No days recorded yet."
        }
        className="h-auto w-full"
      >
        {rows.map((k) => (
          <g key={k}>
            <line
              x1={padL}
              x2={width - padR}
              y1={y(k)}
              y2={y(k)}
              strokeDasharray={k === 0 ? undefined : "3 3"}
              className={k === 0 ? "stroke-stone-500 dark:stroke-zinc-400" : "stroke-stone-300 dark:stroke-zinc-700"}
            />
            <text x={padL - 6} y={y(k) + 3} textAnchor="end" className="fill-stone-500 text-[10px] dark:fill-zinc-400">
              {k}
            </text>
          </g>
        ))}
        {dayTicks.map((i) => (
          <text key={i} x={x(i)} y={height - 8} textAnchor="middle" className="fill-stone-500 text-[10px] dark:fill-zinc-400">
            {i + 1}
          </text>
        ))}
        {hasPeak && (
          <g>
            <line
              x1={x(peak.i)}
              x2={x(peak.i)}
              y1={y(0)}
              y2={y(peak.n)}
              strokeDasharray="3 3"
              className="stroke-stone-300 dark:stroke-zinc-700"
            />
            <text x={x(peak.i)} y={y(peak.n) - 6} textAnchor="middle" className="fill-stone-900 text-[10px] font-semibold dark:fill-zinc-100">
              Max
            </text>
          </g>
        )}
        <polyline points={points} fill="none" strokeWidth={2} strokeLinejoin="round" className="stroke-stone-900 dark:stroke-zinc-100" />
        {plotted.map(({ i, n }) => (
          <circle key={i} cx={x(i)} cy={y(n)} r={2.5} className="fill-stone-900 dark:fill-zinc-100" />
        ))}
      </svg>
      <p className="mt-2 text-sm font-semibold tracking-wide">EVERY DAY COUNTS.</p>
    </figure>
  );
}

/** The score sheet: one column per day, and a filled square in the row for that day's count. */
function ScoreSheet({ data }: { data: MonthData }) {
  const top = Math.max(data.habits.length, 1);
  const rows = Array.from({ length: top + 1 }, (_, k) => top - k);

  return (
    <div className="hidden overflow-x-auto md:block print:block">
      <table className="border-collapse text-xs tabular-nums">
        <caption className="sr-only">Habits done each day. Each column is a day; the filled square is the number done.</caption>
        <thead>
          <tr>
            <th scope="col" className="pr-3 text-left font-semibold">
              Done!
            </th>
            {data.days.map((day, i) => (
              <th key={day} scope="col" className="min-w-7 border border-stone-300 px-1 py-1 font-medium dark:border-zinc-700">
                {i + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row}>
              <th scope="row" className="pr-3 text-right font-semibold">
                {row}
              </th>
              {data.days.map((day, i) => {
                const filled = day <= data.today && data.totals[i] === row;
                return (
                  <td key={day} className="border border-stone-300 p-0 dark:border-zinc-700">
                    <div className="grid h-7 w-7 place-items-center">
                      {filled && (
                        <span className="score-fill block size-3.5 rounded-sm bg-stone-900 dark:bg-zinc-100">
                          <span className="sr-only">
                            Day {i + 1}: {row} done
                          </span>
                        </span>
                      )}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
