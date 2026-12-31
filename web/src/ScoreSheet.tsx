import type { MonthData } from "./api";

/** The paper score sheet: a score graph beside a day-by-day grid of habits done. */
export function ScorePanel({ data }: { data: MonthData }) {
  return (
    <div className="flex flex-col gap-8 md:flex-row md:items-start print:flex-row print:gap-6">
      <ScoreGraph data={data} />
      <ScoreSheet data={data} />
    </div>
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
      <p className="mt-3 text-sm font-bold tracking-wide">EVERY DAY COUNTS.</p>
      <p className="text-xs text-stone-600 dark:text-zinc-400">Track it. Improve it.</p>
      <p className="text-xs text-stone-600 dark:text-zinc-400">Become your best self.</p>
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
