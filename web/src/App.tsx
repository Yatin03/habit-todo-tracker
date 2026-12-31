import { type ReactNode, useCallback, useEffect, useState } from "react";
import {
  api,
  ApiError,
  type Dashboard,
  type HabitView,
  type HistoryEntry,
  type MonthData,
  type TaskView,
} from "./api";
import { NEXT_THEME, applyTheme, saveTheme, storedTheme, type Theme } from "./theme";
import { BUTTON_QUIET, ErrorBox, Skeleton } from "./ui";
import { Today } from "./views/Today";
import { MonthView } from "./views/Month";
import { Stats } from "./views/Stats";
import { Manage } from "./views/Manage";
import { History } from "./views/History";

const ROUTES = [
  { id: "today", label: "Today" },
  { id: "month", label: "Month" },
  { id: "stats", label: "Stats" },
  { id: "manage", label: "Manage" },
  { id: "history", label: "History" },
] as const;
type Route = (typeof ROUTES)[number]["id"];

function routeFromHash(): Route {
  // The Year view now lives under Stats; old #/year links still work.
  const id = window.location.hash.replace(/^#\/?/, "");
  if (id === "year") return "stats";
  return ROUTES.some((r) => r.id === id) ? (id as Route) : "today";
}

function message(error: unknown): string {
  return error instanceof ApiError ? error.message : "Something went wrong. Try again.";
}

export function App() {
  const [route, setRoute] = useState<Route>(routeFromHash);
  const [theme, setTheme] = useState<Theme>(storedTheme);
  const [dash, setDash] = useState<Dashboard | null>(null);
  const [dashError, setDashError] = useState<string | null>(null);
  const [todayMonth, setTodayMonth] = useState<MonthData | null>(null);
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);
  const [monthRef, setMonthRef] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const [monthData, setMonthData] = useState<MonthData | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    applyTheme(theme);
    if (theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [theme]);

  useEffect(() => {
    const label = ROUTES.find((r) => r.id === route)?.label ?? "";
    document.title = `Habit & Todo Tracker · ${label}`;
  }, [route]);

  const loadDash = useCallback(async () => {
    try {
      setDash(await api.dashboard());
      setDashError(null);
    } catch (e) {
      setDashError(message(e));
    }
  }, []);

  const loadTodayMonth = useCallback(async (todayKey: string) => {
    try {
      setTodayMonth(await api.month(Number(todayKey.slice(0, 4)), Number(todayKey.slice(5, 7))));
    } catch (e) {
      setNotice(message(e));
    }
  }, []);

  const loadMonth = useCallback(async (ref: { year: number; month: number }) => {
    try {
      setMonthData(await api.month(ref.year, ref.month));
    } catch (e) {
      setNotice(message(e));
    }
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      setHistory(await api.history());
    } catch (e) {
      setNotice(message(e));
    }
  }, []);

  useEffect(() => {
    void loadDash();
  }, [loadDash]);

  const todayKey = dash?.today;
  useEffect(() => {
    if (route === "today" && todayKey) void loadTodayMonth(todayKey);
    if (route === "month") void loadMonth(monthRef);
    if (route === "history") void loadHistory();
  }, [route, todayKey, monthRef, loadTodayMonth, loadMonth, loadHistory]);

  const refresh = useCallback(async () => {
    await loadDash();
    if (route === "today" && todayKey) await loadTodayMonth(todayKey);
    if (route === "month") await loadMonth(monthRef);
    if (route === "history") await loadHistory();
  }, [route, todayKey, monthRef, loadDash, loadTodayMonth, loadMonth, loadHistory]);

  // The window can stay open for days: coming back to it must show the right day.
  useEffect(() => {
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  // Ticks feel instant: the card updates first, then the server confirms.
  async function tick(habit: HabitView, done: boolean) {
    if (!dash) return;
    setDash({
      ...dash,
      habits: dash.habits.map((h) => (h.id === habit.id ? { ...h, done_today: done } : h)),
    });
    try {
      await api.setDay(habit.id, dash.today, done);
      await refresh();
    } catch (e) {
      setNotice(message(e));
      await loadDash();
    }
  }

  async function addTask(title: string, due: string, expires: boolean) {
    try {
      await api.createTask(title, due, expires);
      await refresh();
    } catch (e) {
      setNotice(message(e));
    }
  }

  async function setTaskDone(task: TaskView, done: boolean) {
    try {
      await api.setTaskDone(task.id, done);
      await refresh();
    } catch (e) {
      setNotice(message(e));
    }
  }

  async function setDay(habitId: string, day: string, done: boolean) {
    try {
      await api.setDay(habitId, day, done);
      await refresh();
    } catch (e) {
      setNotice(message(e));
    }
  }

  function cycleTheme() {
    const next = NEXT_THEME[theme];
    saveTheme(next);
    setTheme(next);
  }

  let body: ReactNode;
  if (dashError && !dash) {
    body = <ErrorBox message={dashError} onRetry={() => void loadDash()} />;
  } else if (!dash) {
    body = <Skeleton label="Loading your habits" />;
  } else if (route === "today") {
    const today = dash.habits.filter((h) => !h.archived && !h.ended);
    body = (
      <div className="mx-auto max-w-3xl">
      <Today
        habits={today}
        tasks={dash.tasks}
        today={dash.today}
        monthData={todayMonth}
        onTick={(h, d) => void tick(h, d)}
        onAddTask={addTask}
        onTaskDone={(t, d) => void setTaskDone(t, d)}
      />
      </div>
    );
  } else if (route === "month") {
    body =
      monthData &&
      monthData.year === monthRef.year &&
      monthData.month === monthRef.month ? (
        <MonthView
          data={monthData}
          onToggle={(id, day, done) => void setDay(id, day, done)}
          onMonth={(delta) =>
            setMonthRef((ref) => {
              const index = ref.year * 12 + (ref.month - 1) + delta;
              return { year: Math.floor(index / 12), month: (index % 12) + 1 };
            })
          }
        />
      ) : (
        <Skeleton label="Loading the month" />
      );
  } else if (route === "stats") {
    body = <Stats dashboard={dash} onSetDay={(id, day, done) => void setDay(id, day, done)} />;
  } else if (route === "manage") {
    body = (
      <Manage
        habits={dash.habits}
        onChanged={refresh}
        onError={(m) => setNotice(m)}
      />
    );
  } else {
    body = <History entries={history} habits={dash.habits} />;
  }

  return (
    <div className="min-h-dvh">
      <header className="no-print sticky top-0 z-20 border-b border-stone-200 bg-stone-50/90 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <a href="#/today" className="flex items-center gap-2 rounded-lg font-semibold">
            <span aria-hidden="true" className="grid size-7 grid-cols-2 gap-0.5 rounded-md bg-stone-900 p-1 dark:bg-zinc-100">
              <span className="rounded-sm bg-teal-400" />
              <span className="rounded-sm bg-teal-600" />
              <span className="rounded-sm bg-teal-600" />
              <span className="rounded-sm bg-teal-300" />
            </span>
            Habit & Todo Tracker
          </a>
          <nav aria-label="Main">
            <ul className="flex flex-wrap gap-1">
              {ROUTES.map((r) => (
                <li key={r.id}>
                  <a
                    href={`#/${r.id}`}
                    aria-current={route === r.id ? "page" : undefined}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 dark:focus-visible:outline-zinc-100 ${
                      route === r.id
                        ? "bg-stone-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                        : "text-stone-700 hover:bg-stone-200 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {r.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <button type="button" onClick={cycleTheme} className={BUTTON_QUIET} aria-label={`Theme is ${theme}. Change theme`}>
            Theme: {theme}
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        {notice && (
          <div role="alert" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-100">
            <span>{notice}</span>
            <span className="flex gap-2">
              <button type="button" className={BUTTON_QUIET} onClick={() => void refresh()}>
                Try again
              </button>
              <button type="button" className={BUTTON_QUIET} onClick={() => setNotice(null)}>
                Dismiss
              </button>
            </span>
          </div>
        )}
        {body}
      </main>
    </div>
  );
}
