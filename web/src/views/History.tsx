import type { HabitView, HistoryEntry } from "../api";
import { longDay } from "../format";
import { CARD, Empty } from "../ui";

interface Props {
  entries: HistoryEntry[] | null;
  habits: HabitView[];
}

export function History({ entries, habits }: Props) {
  const names = new Map(habits.map((h) => [h.id, h.name]));
  if (entries === null) return <p className="text-stone-600 dark:text-zinc-400">Loading history…</p>;

  const groups = new Map<string, HistoryEntry[]>();
  for (const entry of entries) {
    const key = localKey(new Date(entry.when));
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }

  return (
    <section aria-labelledby="history-heading" className="space-y-6">
      <div>
        <h1 id="history-heading" className="text-2xl font-semibold tracking-tight">
          History
        </h1>
        <p className="text-sm text-stone-600 dark:text-zinc-400">
          Every change is a git commit in your data repo. Nothing here is ever rewritten.
        </p>
      </div>
      {entries.length === 0 ? (
        <Empty title="No history yet">Your first tick will show up here.</Empty>
      ) : (
        [...groups].map(([key, items]) => (
          <div key={key}>
            <h2 className="mb-2 text-sm font-semibold text-stone-600 dark:text-zinc-400">{longDay(key)}</h2>
            <ol className={`${CARD} divide-y divide-stone-200 p-0 dark:divide-zinc-800`}>
              {items.map((entry) => (
                <li key={entry.sha} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3">
                  <time dateTime={entry.when} className="w-14 text-sm tabular-nums text-stone-600 dark:text-zinc-400">
                    {new Date(entry.when).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
                  </time>
                  <span className="font-medium">{describe(entry, names)}</span>
                  <code className="ml-auto text-xs text-stone-500 dark:text-zinc-500" title={entry.subject}>
                    {entry.sha.slice(0, 7)}
                  </code>
                </li>
              ))}
            </ol>
          </div>
        ))
      )}
    </section>
  );
}

function describe(entry: HistoryEntry, names: Map<string, string>): string {
  if (entry.habit_id && entry.verb) {
    const name = names.get(entry.habit_id) ?? entry.habit_id;
    return entry.verb === "done" ? `${name} ticked` : `${name} unticked`;
  }
  const subject = entry.subject;
  if (subject === "habitgit: init") return "Data repo created";
  if (subject.startsWith("demo:")) return "Made-up demo data added";
  const match = /^habits: (add|edit|archive|restore) (.+)$/.exec(subject);
  if (match) {
    const name = names.get(match[2]) ?? match[2];
    const verbs: Record<string, string> = {
      add: `Added habit ${name}`,
      edit: `Edited habit ${name}`,
      archive: `Archived ${name}`,
      restore: `Restored ${name}`,
    };
    return verbs[match[1]];
  }
  if (subject === "habits: reorder") return "Reordered habits";
  const todo = /^task: (add|done|reopen) (.+)$/.exec(subject);
  if (todo) {
    const words = { add: "To-do added", done: "To-do done", reopen: "To-do reopened" } as const;
    return `${words[todo[1] as keyof typeof words]}: ${todo[2]}`;
  }
  return subject;
}

function localKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
