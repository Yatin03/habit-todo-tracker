export type ScheduleType = "daily" | "weekdays" | "per_week";

export interface Schedule {
  type: ScheduleType;
  days?: string[];
  times?: number;
  ends?: string | null;
}

export interface HabitView {
  id: string;
  name: string;
  icon: string;
  colour: string;
  archived: boolean;
  ended: boolean;
  schedule: Schedule;
  scheduled_today: boolean;
  done_today: boolean;
  current_streak: number;
  longest_streak: number;
  rate_30: number | null;
  week: { done: number; target: number } | null;
}

export interface TaskView {
  id: string;
  title: string;
  due: string;
  done: boolean;
  expires: boolean;
  delay_days: number;
}

export interface Dashboard {
  today: string;
  habits: HabitView[];
  overall_rate_30: number | null;
  tasks: TaskView[];
}

export type HeatState = "done" | "missed" | "skipped" | "open" | "future" | "neutral" | "ended";

export interface YearDay {
  day: string;
  overall: number | null;
  habits: Record<string, HeatState>;
}

export interface YearData {
  year: number;
  today: string;
  days: YearDay[];
}

export interface MonthRow {
  id: string;
  name: string;
  icon: string;
  colour: string;
  done_count: number;
  states: HeatState[];
}

export interface MonthData {
  year: number;
  month: number;
  today: string;
  days: string[];
  totals: number[];
  habits: MonthRow[];
}

export interface HistoryEntry {
  when: string;
  subject: string;
  habit_id: string | null;
  verb: "done" | "undo" | null;
  day: string | null;
}

export interface HabitInput {
  name: string;
  icon: string;
  colour: string;
  schedule: Schedule;
}

export class ApiError extends Error {}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, headers: {} };
  if (method !== "GET") {
    // The custom header makes browsers send a CORS preflight for cross-site pages,
    // which the server refuses. Same-origin requests pass.
    init.headers = { "Content-Type": "application/json", "X-Habit-Todo": "1" };
    init.body = JSON.stringify(body ?? {});
  }
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiError("Habit & Todo Tracker has stopped. Run `habit-todo` in a terminal, then press Try again.");
  }
  if (!res.ok) {
    let detail = `Something went wrong (${res.status}).`;
    try {
      const data = (await res.json()) as { detail?: unknown };
      if (typeof data.detail === "string") detail = data.detail;
    } catch {
      // Keep the generic message when the body is not JSON.
    }
    throw new ApiError(detail);
  }
  return (await res.json()) as T;
}

export const api = {
  dashboard: () => request<Dashboard>("GET", "/api/dashboard"),
  year: (year: number) => request<YearData>("GET", `/api/year/${year}`),
  month: (year: number, month: number) => request<MonthData>("GET", `/api/month/${year}/${month}`),
  history: () => request<HistoryEntry[]>("GET", "/api/history?limit=300"),
  setDay: (habitId: string, day: string, done: boolean) =>
    request<{ changed: boolean }>("PUT", `/api/habits/${habitId}/days/${day}`, { done }),
  createHabit: (input: HabitInput) => request<{ id: string }>("POST", "/api/habits", input),
  updateHabit: (habitId: string, patch: Partial<HabitInput> & { archived?: boolean }) =>
    request<{ id: string }>("PATCH", `/api/habits/${habitId}`, patch),
  createTask: (title: string, due: string, expires: boolean) =>
    request<{ id: string }>("POST", "/api/tasks", { title, due, expires }),
  setTaskDone: (taskId: string, done: boolean) =>
    request<{ changed: boolean }>("PUT", `/api/tasks/${taskId}/done`, { done }),
  reorder: (ids: string[]) => request<{ ok: boolean }>("PUT", "/api/habits/order", { ids }),
};
