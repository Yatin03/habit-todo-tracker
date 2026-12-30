import type { HeatState, MonthData, MonthRow } from "../api";
import { colourOf } from "../colours";
import { HabitIcon } from "../icons";
import { BUTTON_QUIET, CARD } from "../ui";

interface Props {
  data: MonthData;
  onToggle: (habitId: string, day: string, done: boolean) => void;
  onMonth: (delta: number) => void;
}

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
            Press a square to tick or untick. Print this page for a paper copy.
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
        <article className={`${CARD} print-sheet overflow-x-auto`}>
          <p className="mb-3 hidden text-sm print:block">
            Name: ______________________________ &nbsp;&nbsp; Month: {label}
          </p>
          <table className="w-full border-collapse text-center text-sm">
            <caption className="sr-only">Habits for {label}. Done counts are on the right.</caption>
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-10 bg-white px-2 py-1 text-left font-semibold dark:bg-zinc-900 print:static">
                  Habits
                </th>
                {data.days.map((day, i) => (
                  <th key={day} scope="col" className="px-px py-1 text-xs font-medium tabular-nums text-stone-600 dark:text-zinc-400">
                    {i + 1}
                  </th>
                ))}
                <th scope="col" className="px-2 py-1 font-semibold">
                  Done
                </th>
              </tr>
            </thead>
            <tbody>
              {data.habits.map((habit) => (
                <HabitRow key={habit.id} habit={habit} days={data.days} onToggle={onToggle} />
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-stone-900 dark:border-zinc-100">
                <th scope="row" className="sticky left-0 z-10 bg-white px-2 py-1 text-left font-semibold dark:bg-zinc-900 print:static">
                  Done each day
                </th>
                {data.totals.map((n, i) => (
                  <td key={data.days[i]} className="py-1 font-semibold tabular-nums">
                    {n}
                  </td>
                ))}
                <td className="pl-2 py-1 font-semibold tabular-nums">{total}</td>
              </tr>
            </tfoot>
          </table>
          <ScoreGraph totals={data.totals} max={data.habits.length} />
        </article>
      )}
    </section>
  );
}

function HabitRow({
  habit,
  days,
  onToggle,
}: {
  habit: MonthRow;
  days: string[];
  onToggle: Props["onToggle"];
}) {
  const colour = colourOf(habit.colour);
  return (
    <tr className="border-t border-stone-200 dark:border-zinc-800">
      <th scope="row" className="sticky left-0 z-10 max-w-36 truncate bg-white py-1 pr-2 text-left font-medium dark:bg-zinc-900 print:static">
        <span className="flex items-center gap-2">
          <HabitIcon name={habit.icon} className="size-4" />
          {habit.name}
        </span>
      </th>
      {habit.states.map((state, i) => (
        <td key={days[i]} className="p-px">
          <DayCell
            habitName={habit.name}
            day={days[i]}
            state={state}
            fill={colour.fill.replace("fill-", "bg-")}
            onToggle={onToggle}
            habitId={habit.id}
          />
        </td>
      ))}
      <td className="pl-2 py-1 font-semibold tabular-nums">{habit.done_count}</td>
    </tr>
  );
}

const CELL = "mx-auto grid h-6 w-6 place-items-center rounded-md text-xs font-semibold";

function DayCell({
  habitId,
  habitName,
  day,
  state,
  fill,
  onToggle,
}: {
  habitId: string;
  habitName: string;
  day: string;
  state: HeatState;
  fill: string;
  onToggle: Props["onToggle"];
}) {
  const dayNumber = Number(day.slice(8));
  const when = `${habitName}, day ${dayNumber}`;
  if (state === "done") {
    return (
      <button
        type="button"
        data-day={day}
        aria-pressed="true"
        aria-label={`${when}: done. Press to untick`}
        onClick={() => onToggle(habitId, day, false)}
        className={`${CELL} month-done ${fill} text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 dark:focus-visible:outline-zinc-100`}
      >
        <span aria-hidden="true">✓</span>
      </button>
    );
  }
  if (state === "future") {
    return <span aria-label={`${when}: upcoming`} className={`${CELL} bg-stone-50 dark:bg-zinc-900`} />;
  }
  if (state === "skipped") {
    return (
      <span aria-label={`${when}: not scheduled`} className={`${CELL} text-stone-400`}>
        <span aria-hidden="true">–</span>
      </span>
    );
  }
  // Scheduled and not done, or today still open, or a weekly goal day.
  const open = state === "open";
  const note = state === "open" ? "not yet today" : state === "neutral" ? "not done (weekly goal)" : "not done";
  return (
    <button
      type="button"
      data-day={day}
      aria-pressed="false"
      aria-label={`${when}: ${note}. Press to tick`}
      onClick={() => onToggle(habitId, day, true)}
      className={`${CELL} border ${
        open ? "border-2 border-dashed border-stone-900 dark:border-zinc-100" : "border-stone-300 dark:border-zinc-600"
      } hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 dark:hover:bg-zinc-800 dark:focus-visible:outline-zinc-100`}
    >
      <span className="sr-only">not done</span>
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
