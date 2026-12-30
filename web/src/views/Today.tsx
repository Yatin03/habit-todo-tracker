import { Check } from "lucide-react";
import type { HabitView } from "../api";
import { colourOf } from "../colours";
import { longDay, scheduleLabel, streakText } from "../format";
import { HabitIcon } from "../icons";
import { BUTTON_QUIET, CARD, Empty } from "../ui";

interface Props {
  habits: HabitView[];
  today: string;
  onTick: (habit: HabitView, done: boolean) => void;
}

export function Today({ habits, today, onTick }: Props) {
  return (
    <section aria-labelledby="today-heading" className="space-y-5">
      <div>
        <h1 id="today-heading" className="text-2xl font-semibold tracking-tight">
          Today
        </h1>
        <p className="text-stone-600 dark:text-zinc-400">{longDay(today)}</p>
      </div>
      {habits.length === 0 ? (
        <Empty title="No habits yet">
          Add your first habit in <a className="underline" href="#/manage">Manage</a>. Each tick
          becomes one commit in your data repo.
        </Empty>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2" aria-label="Habits for today">
          {habits.map((habit) => (
            <li key={habit.id}>
              <HabitCard habit={habit} onTick={onTick} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function HabitCard({ habit, onTick }: { habit: HabitView; onTick: Props["onTick"] }) {
  const colour = colourOf(habit.colour);
  const done = habit.done_today;
  const notScheduled = habit.schedule.type !== "per_week" && !habit.scheduled_today;
  return (
    <article className={`${CARD} flex h-full flex-col gap-4`} aria-labelledby={`habit-${habit.id}`}>
      <header className="flex items-start gap-3">
        <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${colour.soft}`}>
          <HabitIcon name={habit.icon} />
        </span>
        <div className="min-w-0">
          <h2 id={`habit-${habit.id}`} className="truncate text-lg font-semibold">
            {habit.name}
          </h2>
          <p className="text-sm text-stone-600 dark:text-zinc-400">
            {scheduleLabel(habit.schedule)}
            {notScheduled && " · not scheduled today"}
          </p>
        </div>
      </header>
      <p className="text-sm text-stone-700 dark:text-zinc-300">{streakText(habit)}</p>
      <div className="mt-auto flex items-stretch gap-2">
        <button
          type="button"
          aria-pressed={done}
          onClick={() => onTick(habit, !done)}
          className={`flex flex-1 items-center justify-center rounded-2xl px-5 py-4 text-lg font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 dark:focus-visible:outline-zinc-100 ${
            done
              ? `${colour.fill.replace("fill-", "bg-")} text-white`
              : "border-2 border-stone-900 text-stone-900 hover:bg-stone-100 dark:border-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800"
          }`}
        >
          {/* Keyed on state, so the pop animation replays on every change. */}
          <span key={String(done)} className="inline-flex items-center gap-2 motion-safe:animate-pop">
            {done ? (
              <>
                <Check aria-hidden="true" className="size-5" />
                Done today
              </>
            ) : (
              `Tick ${habit.name}`
            )}
          </span>
        </button>
        {done && (
          <button type="button" onClick={() => onTick(habit, false)} className={BUTTON_QUIET}>
            Undo
          </button>
        )}
      </div>
    </article>
  );
}
