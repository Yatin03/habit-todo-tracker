import { type FormEvent, useState } from "react";
import { Check } from "lucide-react";
import type { HabitView, MonthData, TaskView } from "../api";
import { colourOf } from "../colours";
import { longDay, scheduleLabel, shortDay, streakText } from "../format";
import { HabitIcon } from "../icons";
import { ScorePanel } from "../ScoreSheet";
import { BUTTON_QUIET, CARD, Empty, INPUT } from "../ui";

interface Props {
  habits: HabitView[];
  tasks: TaskView[];
  today: string;
  monthData: MonthData | null;
  onTick: (habit: HabitView, done: boolean) => void;
  onAddTask: (title: string, due: string, expires: boolean) => Promise<void>;
  onTaskDone: (task: TaskView, done: boolean) => void;
}

export function Today({ habits, tasks, today, monthData, onTick, onAddTask, onTaskDone }: Props) {
  const delayed = tasks.filter((t) => !t.done && t.delay_days > 0);
  const todays = tasks.filter((t) => !delayed.includes(t));

  return (
    <div className="space-y-8">
      <header>
        <p className="text-sm font-medium text-stone-500 dark:text-zinc-400">{longDay(today)}</p>
        <h1 className="text-3xl font-semibold tracking-tight">Today</h1>
      </header>

      <Section title="Habits" count={habits.length}>
        {habits.length === 0 ? (
          <Empty title="No habits yet">
            Add your first habit in <a className="underline" href="#/manage">Manage</a>.
          </Empty>
        ) : (
          <ul className={`${CARD} divide-y divide-stone-200 p-0! dark:divide-zinc-800`} aria-label="Habits for today">
            {habits.map((habit) => (
              <HabitRow key={habit.id} habit={habit} onTick={onTick} />
            ))}
          </ul>
        )}
      </Section>

      {monthData && (
        <section aria-labelledby="sheet-heading" className={`${CARD} space-y-4`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="sheet-heading" className="font-semibold">
              Score sheet
            </h2>
            <p className="text-sm text-stone-600 dark:text-zinc-400">
              {new Date(monthData.year, monthData.month - 1, 1).toLocaleDateString(undefined, {
                month: "long",
                year: "numeric",
              })}
            </p>
          </div>
          <ScorePanel data={monthData} />
        </section>
      )}

      <Section title="To-dos" count={todays.length}>
        <AddTaskForm key={today} today={today} onAdd={onAddTask} />
        {todays.length > 0 && (
          <ul className={`${CARD} mt-3 divide-y divide-stone-200 p-0! dark:divide-zinc-800`} aria-label="To-dos for today">
            {todays.map((task) => (
              <TaskRow key={task.id} task={task} onDone={onTaskDone} />
            ))}
          </ul>
        )}
      </Section>

      {delayed.length > 0 && (
        <section aria-labelledby="delayed-heading" className="space-y-3">
          <h2 id="delayed-heading" className="text-sm font-semibold uppercase tracking-wide text-rose-700 dark:text-rose-400">
            Delayed · {delayed.length}
          </h2>
          <ul className="divide-y divide-rose-200 overflow-hidden rounded-2xl border border-rose-300 bg-rose-50 dark:divide-rose-900 dark:border-rose-800 dark:bg-rose-950/40" aria-label="Delayed to-dos">
            {delayed.map((task) => (
              <li key={task.id} className="flex items-center gap-4 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium break-words text-rose-900 dark:text-rose-100">{task.title}</p>
                  <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
                    Delayed {task.delay_days} {task.delay_days === 1 ? "day" : "days"} · was due {shortDay(task.due)}
                  </p>
                </div>
                <button type="button" onClick={() => onTaskDone(task, true)} className={BUTTON_QUIET}>
                  Mark done
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  const id = `section-${title.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <section aria-labelledby={id} className="space-y-3">
      <h2 id={id} className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-stone-500 dark:text-zinc-400">
        {title}
        <span className="rounded-full bg-stone-200 px-2 py-0.5 text-xs normal-case tabular-nums text-stone-700 dark:bg-zinc-800 dark:text-zinc-300">
          {count}
        </span>
      </h2>
      {children}
    </section>
  );
}

function HabitRow({ habit, onTick }: { habit: HabitView; onTick: Props["onTick"] }) {
  const colour = colourOf(habit.colour);
  const done = habit.done_today;
  const notScheduled = habit.schedule.type !== "per_week" && !habit.scheduled_today;
  return (
    <li className="flex items-center gap-4 px-4 py-3.5">
      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${colour.soft}`}>
        <HabitIcon name={habit.icon} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium break-words sm:truncate">{habit.name}</p>
        <p className="text-sm text-stone-600 sm:truncate dark:text-zinc-400">
          {streakText(habit)}
          {notScheduled && " · not scheduled today"}
          {habit.schedule.type !== "daily" && ` · ${scheduleLabel(habit.schedule)}`}
        </p>
      </div>
      {done ? (
        <span key="done" className="inline-flex items-center gap-2 motion-safe:animate-pop">
          <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold text-white ${colour.fill.replace("fill-", "bg-")}`}>
            <Check aria-hidden="true" className="size-4" />
            <span>
              Done<span className="max-sm:sr-only"> today</span>
            </span>
          </span>
          <button type="button" onClick={() => onTick(habit, false)} className={BUTTON_QUIET}>
            Undo
          </button>
        </span>
      ) : (
        <button
          type="button"
          key="tick"
          aria-label={`Tick ${habit.name}`}
          onClick={() => onTick(habit, true)}
          className="rounded-xl border border-stone-900 px-4 py-2 text-sm font-semibold text-stone-900 hover:bg-stone-900 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 dark:border-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-100 dark:hover:text-zinc-900 dark:focus-visible:outline-zinc-100"
        >
          Tick
        </button>
      )}
    </li>
  );
}

function TaskRow({ task, onDone }: { task: TaskView; onDone: Props["onTaskDone"] }) {
  return (
    <li className="flex items-center gap-4 px-4 py-3">
      <button
        type="button"
        role="checkbox"
        aria-checked={task.done}
        aria-label={task.title}
        onClick={() => onDone(task, !task.done)}
        className={`grid size-6 shrink-0 place-items-center rounded-md border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 dark:focus-visible:outline-zinc-100 ${
          task.done ? "border-teal-600 bg-teal-600 text-white" : "border-stone-400 dark:border-zinc-500"
        }`}
      >
        {task.done && <Check aria-hidden="true" className="size-4" />}
      </button>
      <p className={`min-w-0 flex-1 truncate ${task.done ? "text-stone-500 line-through dark:text-zinc-500" : "font-medium"}`}>
        {task.title}
      </p>
      {task.expires && !task.done && (
        <span className="shrink-0 rounded-full border border-stone-300 px-2 py-0.5 text-xs text-stone-600 dark:border-zinc-700 dark:text-zinc-400">
          Today only
        </span>
      )}
      <span className="text-sm text-stone-600 dark:text-zinc-400">{task.done ? "Done" : "Open"}</span>
    </li>
  );
}

function AddTaskForm({ today, onAdd }: { today: string; onAdd: Props["onAddTask"] }) {
  const [title, setTitle] = useState("");
  const [due, setDue] = useState(today);
  const [expires, setExpires] = useState(true);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    try {
      await onAdd(title, due, expires);
      setTitle("");
      setExpires(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <div className="min-w-48 flex-1">
        <label htmlFor="new-todo" className="sr-only">
          New to-do
        </label>
        <input
          id="new-todo"
          className={INPUT}
          placeholder="Add a to-do, e.g. Call the bank"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="todo-due" className="mb-1 block text-xs text-stone-600 dark:text-zinc-400">
          Due
        </label>
        <input id="todo-due" type="date" className={INPUT} value={due} onChange={(e) => setDue(e.target.value)} />
      </div>
      <label className="flex cursor-pointer items-center gap-2 pb-2.5 text-sm">
        <input
          type="checkbox"
          checked={expires}
          onChange={(e) => setExpires(e.target.checked)}
          className="size-4 accent-stone-900 dark:accent-zinc-100"
        />
        Expires at end of day
      </label>
      <button
        type="submit"
        disabled={!title.trim() || busy || !due}
        className="rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-stone-700 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
      >
        Add to-do
      </button>
    </form>
  );
}
