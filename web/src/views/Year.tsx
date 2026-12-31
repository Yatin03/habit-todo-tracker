import { type ReactNode, useState } from "react";
import type { HabitView, HeatState, YearData, YearDay } from "../api";
import { type HeatCell, Heatmap, type Shape } from "../Heatmap";
import { colourOf, OVERALL_RAMP } from "../colours";
import { longDay, shortDay } from "../format";
import { HabitIcon } from "../icons";
import { BUTTON_QUIET, CARD } from "../ui";

const STATE_TEXT: Record<HeatState, string> = {
  done: "done",
  missed: "not done",
  skipped: "not scheduled",
  open: "not yet today",
  future: "upcoming",
  neutral: "not done (weekly goal)",
  ended: "ended",
};

const SHAPE: Record<HeatState, Shape> = {
  done: "filled",
  missed: "hatched",
  skipped: "dot",
  open: "dashed",
  future: "faint",
  neutral: "outline",
  ended: "faint",
};

interface Props {
  data: YearData;
  habits: HabitView[];
  onSetDay: (habitId: string, day: string, done: boolean) => void;
  onYear: (delta: number) => void;
}

export function Year({ data, habits, onSetDay, onYear }: Props) {
  const [habitId, setHabitId] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const active = habits.filter((h) => !h.archived);
  const byId = new Map(habits.map((h) => [h.id, h]));
  const viewing = habitId ? byId.get(habitId) : undefined;

  const cells: HeatCell[] = data.days.map((day) =>
    viewing ? habitCell(day, viewing) : overallCell(day, active, data.today),
  );
  const todayKey = data.today;
  const selectedDay = data.days.find((d) => d.day === selected);

  return (
    <section aria-labelledby="year-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="year-heading" className="text-2xl font-semibold tracking-tight">
            {data.year}
          </h2>
          <p className="text-sm text-stone-600 dark:text-zinc-400">
            Click a day to edit it. Use arrow keys to move between days.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" className={BUTTON_QUIET} onClick={() => onYear(-1)} aria-label={`Show ${data.year - 1}`}>
            ← {data.year - 1}
          </button>
          {data.year < new Date().getFullYear() && (
            <button type="button" className={BUTTON_QUIET} onClick={() => onYear(1)} aria-label={`Show ${data.year + 1}`}>
              {data.year + 1} →
            </button>
          )}
        </div>
      </div>

      <div role="group" aria-label="Choose overall or one habit" className="flex flex-wrap gap-2">
        <FilterButton active={habitId === null} onClick={() => setHabitId(null)}>
          All habits
        </FilterButton>
        {active.map((h) => (
          <FilterButton key={h.id} active={habitId === h.id} onClick={() => setHabitId(h.id)}>
            <HabitIcon name={h.icon} className="size-4" />
            {h.name}
          </FilterButton>
        ))}
      </div>

      <div className={`${CARD} space-y-4`}>
        <Legend viewing={viewing} />
        <p className="text-xs text-stone-500 sm:hidden dark:text-zinc-500">Swipe sideways to see the whole year.</p>
        <Heatmap
          label={viewing ? `${viewing.name} heatmap for ${data.year}` : `Overall heatmap for ${data.year}`}
          cells={cells}
          selected={selected}
          focusDefault={todayKey}
          onSelect={setSelected}
        />
      </div>

      <section aria-live="polite" aria-labelledby="day-heading" className={CARD}>
        {selectedDay ? (
          <DayPanel day={selectedDay} today={data.today} habits={active} onSetDay={onSetDay} />
        ) : (
          <>
            <h2 id="day-heading" className="font-semibold">
              Pick a day
            </h2>
            <p className="text-sm text-stone-600 dark:text-zinc-400">
              Choose any square to tick or untick habits on that day.
            </p>
          </>
        )}
      </section>
    </section>
  );
}

function FilterButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 dark:focus-visible:outline-zinc-100 ${
        active
          ? "border-stone-900 bg-stone-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
          : "border-stone-300 hover:bg-stone-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
      }`}
    >
      {children}
    </button>
  );
}

function Legend({ viewing }: { viewing: HabitView | undefined }) {
  const colour = colourOf(viewing?.colour ?? "teal").fill;
  const items: [string, ReactNode][] = viewing
    ? [
        ["Done", <span key="d" className={`inline-block size-3.5 rounded-sm ${colour}`} />],
        ["Not done", <span key="m" className="inline-block size-3.5 rounded-sm border border-stone-400 bg-[repeating-linear-gradient(45deg,transparent_0_2px,currentColor_2px_3px)] dark:border-zinc-500" />],
        ["Not scheduled", <span key="s" className="inline-block size-3.5 text-center leading-none text-stone-400">·</span>],
        ["Upcoming", <span key="f" className="inline-block size-3.5 rounded-sm border border-stone-300 bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800" />],
      ]
    : [
        ["Nothing scheduled", <span key="n" className="inline-block size-3.5 text-center leading-none text-stone-400">·</span>],
        ["Less done", <span key="l" className="inline-flex items-center gap-0.5">{OVERALL_RAMP.map((c, i) => <svg key={i} viewBox="0 0 4 4" className="size-2.5" aria-hidden="true"><rect width="4" height="4" rx="1" className={c} /></svg>)}</span>],
        ["Upcoming", <span key="f" className="inline-block size-3.5 rounded-sm border border-stone-300 bg-stone-100 dark:border-zinc-700 dark:bg-zinc-800" />],
      ];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-stone-600 dark:text-zinc-400" aria-label="Legend">
      {items.map(([label, swatch]) => (
        <li key={label} className="flex items-center gap-1.5">
          {swatch}
          {label}
        </li>
      ))}
    </ul>
  );
}

function habitCell(day: YearDay, habit: HabitView): HeatCell {
  const state = day.habits[habit.id] ?? "skipped";
  return {
    day: day.day,
    shape: SHAPE[state],
    fill: colourOf(habit.colour).fill,
    title: `${shortDay(day.day)} · ${habit.name}: ${STATE_TEXT[state]}`,
    disabled: state === "future" || state === "ended",
  };
}

function overallCell(day: YearDay, active: HabitView[], today: string): HeatCell {
  if (day.day > today) {
    return { day: day.day, shape: "faint", title: `${shortDay(day.day)} · upcoming`, disabled: true };
  }
  if (day.overall === null) {
    return { day: day.day, shape: "dot", title: `${shortDay(day.day)} · nothing scheduled` };
  }
  const summary = active
    .filter((h) => day.habits[h.id])
    .map((h) => `${h.name} ${STATE_TEXT[day.habits[h.id]]}`)
    .join(", ");
  return {
    day: day.day,
    shape: "filled",
    fill: OVERALL_RAMP[day.overall],
    title: `${shortDay(day.day)} · ${summary}`,
  };
}

export function DayPanel({
  day,
  today,
  habits,
  onSetDay,
}: {
  day: YearDay;
  today: string;
  habits: HabitView[];
  onSetDay: Props["onSetDay"];
}) {
  const future = day.day > today;
  return (
    <div className="space-y-3">
      <h2 id="day-heading" className="font-semibold">
        {longDay(day.day)}
      </h2>
      {future && (
        <p className="text-sm text-stone-600 dark:text-zinc-400">You can't tick a day that hasn't happened yet.</p>
      )}
      <ul className="divide-y divide-stone-200 dark:divide-zinc-800">
        {habits.map((habit) => {
          const state = day.habits[habit.id] ?? "skipped";
          const done = state === "done";
          return (
            <li key={habit.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="flex items-center gap-2">
                <HabitIcon name={habit.icon} />
                <span className="font-medium">{habit.name}</span>
                <span className="text-sm text-stone-600 dark:text-zinc-400">{STATE_TEXT[state]}</span>
              </span>
              <button
                type="button"
                aria-pressed={done}
                disabled={future}
                onClick={() => onSetDay(habit.id, day.day, !done)}
                className={BUTTON_QUIET}
              >
                {done ? "Mark not done" : "Mark done"}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
