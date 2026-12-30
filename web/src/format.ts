import type { HabitView, Schedule } from "./api";

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar date as YYYY-MM-DD. */
export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function longDay(key: string): string {
  return fromKey(key).toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function shortDay(key: string): string {
  return fromKey(key).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}

export const WEEKDAY_LABELS: Record<string, string> = {
  mon: "Mon",
  tue: "Tue",
  wed: "Wed",
  thu: "Thu",
  fri: "Fri",
  sat: "Sat",
  sun: "Sun",
};
export const WEEKDAY_KEYS = Object.keys(WEEKDAY_LABELS);

export function scheduleLabel(schedule: Schedule): string {
  if (schedule.type === "daily") return "Every day";
  if (schedule.type === "weekdays") {
    return WEEKDAY_KEYS.filter((k) => schedule.days?.includes(k))
      .map((k) => WEEKDAY_LABELS[k])
      .join(", ");
  }
  return `${schedule.times} times a week`;
}

export function percent(value: number | null): string {
  return value === null ? "No data yet" : `${Math.round(value * 100)}%`;
}

export function streakText(habit: HabitView): string {
  if (habit.week) {
    const unit = habit.current_streak === 1 ? "week" : "weeks";
    return `${habit.week.done} of ${habit.week.target} this week · ${habit.current_streak} ${unit} in a row`;
  }
  if (habit.current_streak === 0) return "No streak yet";
  const unit = habit.current_streak === 1 ? "day" : "days";
  return `${habit.current_streak} ${unit} in a row`;
}
