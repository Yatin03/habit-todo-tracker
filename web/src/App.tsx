import { useCallback, useEffect, useState } from "react";
import { type Cell, type Habit, fetchHabits, fetchYear, setDay } from "./api";
import { Heatmap } from "./Heatmap";

const today = new Date();
const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

export function App() {
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cells, setCells] = useState<Cell[] | null>(null);

  const habit = habits?.[0];

  const load = useCallback(async (id: string) => {
    setCells(await fetchYear(id, today.getFullYear()));
  }, []);

  useEffect(() => {
    fetchHabits()
      .then(setHabits)
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    if (habit) load(habit.id).catch((e: Error) => setError(e.message));
  }, [habit, load]);

  async function toggle(day: string, done: boolean) {
    if (!habit) return;
    try {
      await setDay(habit.id, day, done);
      await load(habit.id);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (error) return <p role="alert" className="p-6 text-red-700 dark:text-red-400">{error}</p>;
  if (!habits || !cells) return <p className="p-6 text-zinc-500">Loading…</p>;
  if (!habit) return <p className="p-6">No habits yet.</p>;

  const todayCell = cells.find((c) => c.day === todayKey);

  return (
    <main className="mx-auto max-w-4xl space-y-8 p-6 font-sans text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <section className="rounded-2xl border border-zinc-200 p-6 dark:border-zinc-800">
        <h1 className="text-sm uppercase tracking-wide text-zinc-500">Today</h1>
        <button
          type="button"
          aria-pressed={todayCell?.done}
          onClick={() => todayCell && toggle(todayKey, !todayCell.done)}
          className="mt-2 rounded-xl bg-teal-600 px-6 py-4 text-lg font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 aria-pressed:bg-zinc-700"
        >
          {habit.name}: {todayCell?.done ? "✓ done" : "tick"}
        </button>
      </section>
      <section aria-labelledby="year-heading">
        <h2 id="year-heading" className="mb-3 text-sm uppercase tracking-wide text-zinc-500">
          {today.getFullYear()}
        </h2>
        <Heatmap name={habit.name} cells={cells} onToggle={toggle} />
      </section>
    </main>
  );
}
