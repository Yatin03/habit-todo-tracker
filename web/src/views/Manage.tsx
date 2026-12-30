import { type FormEvent, useState } from "react";
import type { HabitInput, HabitView, ScheduleType } from "../api";
import { api, ApiError } from "../api";
import { COLOUR_CLASSES, COLOUR_KEYS, colourOf } from "../colours";
import { dateKey, scheduleLabel, shortDay, WEEKDAY_KEYS, WEEKDAY_LABELS } from "../format";
import { HabitIcon, ICONS } from "../icons";
import { BUTTON_PRIMARY, BUTTON_QUIET, CARD, INPUT } from "../ui";

type EndMode = "never" | "today" | "date";

interface Props {
  habits: HabitView[];
  onChanged: () => Promise<void>;
  onError: (message: string) => void;
}

export function Manage({ habits, onChanged, onError }: Props) {
  const [editing, setEditing] = useState<HabitView | "new" | null>(null);
  const active = habits.filter((h) => !h.archived);
  const archived = habits.filter((h) => h.archived);

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
      await onChanged();
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "Could not save. Try again.");
    }
  }

  function move(habit: HabitView, delta: number) {
    const i = active.findIndex((h) => h.id === habit.id);
    const j = i + delta;
    if (j < 0 || j >= active.length) return;
    const order = habits.map((h) => h.id);
    const a = order.indexOf(habit.id);
    const b = order.indexOf(active[j].id);
    [order[a], order[b]] = [order[b], order[a]];
    void run(() => api.reorder(order));
  }

  return (
    <section aria-labelledby="manage-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 id="manage-heading" className="text-2xl font-semibold tracking-tight">
            Manage habits
          </h1>
          <p className="text-sm text-stone-600 dark:text-zinc-400">
            Archiving keeps every past tick. Restore brings the habit back.
          </p>
        </div>
        {editing === null && (
          <button type="button" className={BUTTON_PRIMARY} onClick={() => setEditing("new")}>
            Add habit
          </button>
        )}
      </div>

      {editing !== null && (
        <HabitForm
          key={editing === "new" ? "new" : editing.id}
          habit={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await onChanged();
          }}
          onError={onError}
        />
      )}

      {active.length === 0 && editing === null ? (
        <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center dark:border-zinc-700">
          <p className="font-medium">No habits yet</p>
          <p className="mt-1 text-sm text-stone-600 dark:text-zinc-400">Add one to start ticking.</p>
        </div>
      ) : (
        <ol className="space-y-3" aria-label="Active habits, in order">
          {active.map((habit, i) => (
            <li key={habit.id} className={`${CARD} flex flex-wrap items-center gap-3 p-4`}>
              <span className={`grid size-10 place-items-center rounded-xl ${colourOf(habit.colour).soft}`}>
                <HabitIcon name={habit.icon} />
              </span>
              <div className="mr-auto min-w-0">
                <p className="font-medium">{habit.name}</p>
                <p className="text-sm text-stone-600 dark:text-zinc-400">
                  {scheduleLabel(habit.schedule)} · {ICONS[habit.icon]?.label ?? "Habit"} ·{" "}
                  {COLOUR_CLASSES[habit.colour]?.label ?? habit.colour}
                  {habit.schedule.ends && ` · ${habit.ended ? "Ended" : "Ends"} ${shortDay(habit.schedule.ends)}`}
                </p>
              </div>
              <button type="button" className={BUTTON_QUIET} disabled={i === 0} onClick={() => move(habit, -1)} aria-label={`Move ${habit.name} up`}>
                ↑
              </button>
              <button type="button" className={BUTTON_QUIET} disabled={i === active.length - 1} onClick={() => move(habit, 1)} aria-label={`Move ${habit.name} down`}>
                ↓
              </button>
              <button type="button" className={BUTTON_QUIET} onClick={() => setEditing(habit)}>
                Edit<span className="sr-only"> {habit.name}</span>
              </button>
              <button
                type="button"
                className={BUTTON_QUIET}
                onClick={() => {
                  if (window.confirm(`Archive ${habit.name}? Its history is kept.`)) {
                    void run(() => api.updateHabit(habit.id, { archived: true }));
                  }
                }}
              >
                Archive<span className="sr-only"> {habit.name}</span>
              </button>
            </li>
          ))}
        </ol>
      )}

      {archived.length > 0 && (
        <details className={CARD}>
          <summary className="cursor-pointer font-medium">Archived ({archived.length})</summary>
          <ul className="mt-4 space-y-3">
            {archived.map((habit) => (
              <li key={habit.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <span>{habit.name}</span>
                <button type="button" className={BUTTON_QUIET} onClick={() => void run(() => api.updateHabit(habit.id, { archived: false }))}>
                  Restore<span className="sr-only"> {habit.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function HabitForm({
  habit,
  onCancel,
  onSaved,
  onError,
}: {
  habit: HabitView | null;
  onCancel: () => void;
  onSaved: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const initialType: ScheduleType = (habit?.schedule.type as ScheduleType) ?? "daily";
  const [name, setName] = useState(habit?.name ?? "");
  const [icon, setIcon] = useState(habit?.icon ?? "book");
  const [colour, setColour] = useState(habit?.colour ?? "teal");
  const [type, setType] = useState<ScheduleType>(initialType);
  const [days, setDays] = useState<string[]>(habit?.schedule.days ?? ["mon", "tue", "wed", "thu", "fri"]);
  const [times, setTimes] = useState<number>(habit?.schedule.times ?? 3);
  const [endMode, setEndMode] = useState<EndMode>(() => {
    if (!habit?.schedule.ends) return "never";
    return habit.schedule.ends === dateKey(new Date()) ? "today" : "date";
  });
  const [endDate, setEndDate] = useState<string>(habit?.schedule.ends ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  function validate(): Record<string, string> {
    const found: Record<string, string> = {};
    if (!name.trim()) found.name = "Give the habit a name.";
    if (type === "weekdays" && days.length === 0) found.days = "Pick at least one day.";
    if (type === "per_week" && (!Number.isInteger(times) || times < 1 || times > 7)) {
      found.times = "Choose between 1 and 7 times a week.";
    }
    if (endMode === "date" && !endDate) found.ends = "Pick the last day.";
    return found;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;
    const base = type === "weekdays" ? { type, days } : type === "per_week" ? { type, times } : { type };
    const ends = endMode === "never" ? null : endMode === "today" ? dateKey(new Date()) : endDate;
    const schedule = { ...base, ends };
    const input: HabitInput = { name: name.trim(), icon, colour, schedule };
    setSaving(true);
    try {
      if (habit) await api.updateHabit(habit.id, input);
      else await api.createHabit(input);
      await onSaved();
    } catch (e) {
      onError(e instanceof ApiError ? e.message : "Could not save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className={`${CARD} space-y-5`} aria-labelledby="form-heading">
      <h2 id="form-heading" className="font-semibold">
        {habit ? `Edit ${habit.name}` : "New habit"}
      </h2>

      <div>
        <label htmlFor="habit-name" className="mb-1 block text-sm font-medium">
          Name
        </label>
        <input
          id="habit-name"
          className={INPUT}
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? "name-error" : undefined}
          autoFocus
        />
        {errors.name && (
          <p id="name-error" className="mt-1 text-sm text-rose-700 dark:text-rose-400">
            {errors.name}
          </p>
        )}
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Icon</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(ICONS).map(([key, { label, Icon }]) => (
            <label
              key={key}
              className={`grid size-11 cursor-pointer place-items-center rounded-xl border-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 ${
                icon === key ? "border-stone-900 dark:border-zinc-100" : "border-stone-200 dark:border-zinc-700"
              }`}
              title={label}
            >
              <input type="radio" name="icon" value={key} checked={icon === key} onChange={() => setIcon(key)} className="sr-only" />
              <Icon aria-hidden="true" className="size-5" />
              <span className="sr-only">{label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Colour</legend>
        <div className="flex flex-wrap gap-2">
          {COLOUR_KEYS.map((key) => (
            <label key={key} className="flex cursor-pointer items-center gap-2 rounded-full border border-stone-300 px-3 py-1.5 text-sm has-[:checked]:border-stone-900 has-[:checked]:font-medium has-[:focus-visible]:outline-2 dark:border-zinc-700 dark:has-[:checked]:border-zinc-100">
              <input type="radio" name="colour" value={key} checked={colour === key} onChange={() => setColour(key)} className="sr-only" />
              <span aria-hidden="true" className={`size-3.5 rounded-full ${COLOUR_CLASSES[key].swatch}`} />
              {COLOUR_CLASSES[key].label}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">How often</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["daily", "Every day"],
              ["weekdays", "Chosen weekdays"],
              ["per_week", "N times a week"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex cursor-pointer items-center gap-2 rounded-full border border-stone-300 px-3 py-1.5 text-sm has-[:checked]:border-stone-900 has-[:checked]:font-medium has-[:focus-visible]:outline-2 dark:border-zinc-700 dark:has-[:checked]:border-zinc-100">
              <input type="radio" name="schedule" value={key} checked={type === key} onChange={() => setType(key)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>

        {type === "weekdays" && (
          <div className="mt-3">
            <p className="mb-2 text-sm text-stone-600 dark:text-zinc-400">Days</p>
            <div className="flex flex-wrap gap-2">
              {WEEKDAY_KEYS.map((key) => (
                <label key={key} className="flex cursor-pointer items-center gap-2 rounded-lg border border-stone-300 px-3 py-1.5 text-sm has-[:checked]:border-stone-900 has-[:checked]:font-medium has-[:focus-visible]:outline-2 dark:border-zinc-700 dark:has-[:checked]:border-zinc-100">
                  <input
                    type="checkbox"
                    checked={days.includes(key)}
                    onChange={(e) =>
                      setDays(e.target.checked ? [...days, key] : days.filter((d) => d !== key))
                    }
                    className="sr-only"
                  />
                  {WEEKDAY_LABELS[key]}
                </label>
              ))}
            </div>
            {errors.days && <p className="mt-1 text-sm text-rose-700 dark:text-rose-400">{errors.days}</p>}
          </div>
        )}

        {type === "per_week" && (
          <div className="mt-3">
            <label htmlFor="habit-times" className="mb-1 block text-sm">
              Times a week (1 to 7)
            </label>
            <input
              id="habit-times"
              type="number"
              min={1}
              max={7}
              className={`${INPUT} max-w-28`}
              value={times}
              onChange={(e) => setTimes(Number(e.target.value))}
              aria-invalid={Boolean(errors.times)}
            />
            {errors.times && <p className="mt-1 text-sm text-rose-700 dark:text-rose-400">{errors.times}</p>}
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Ends</legend>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["never", "Never"],
              ["today", "Today only"],
              ["date", "On a date"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex cursor-pointer items-center gap-2 rounded-full border border-stone-300 px-3 py-1.5 text-sm has-[:checked]:border-stone-900 has-[:checked]:font-medium has-[:focus-visible]:outline-2 dark:border-zinc-700 dark:has-[:checked]:border-zinc-100">
              <input type="radio" name="ends" value={key} checked={endMode === key} onChange={() => setEndMode(key)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
        {endMode === "date" && (
          <div className="mt-3">
            <label htmlFor="habit-ends" className="mb-1 block text-sm">
              Last day
            </label>
            <input
              id="habit-ends"
              type="date"
              className={`${INPUT} max-w-48`}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              aria-invalid={Boolean(errors.ends)}
            />
            {errors.ends && <p className="mt-1 text-sm text-rose-700 dark:text-rose-400">{errors.ends}</p>}
          </div>
        )}
      </fieldset>

      <div className="flex flex-wrap gap-2">
        <button type="submit" className={BUTTON_PRIMARY} disabled={saving}>
          {saving ? "Saving…" : habit ? "Save changes" : "Add habit"}
        </button>
        <button type="button" className={BUTTON_QUIET} onClick={onCancel}>
          Cancel
        </button>
      </div>
      {Object.keys(errors).length > 0 && <p className="sr-only" role="alert">Please fix the highlighted fields.</p>}
    </form>
  );
}
