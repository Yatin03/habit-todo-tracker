export interface Habit {
  id: string;
  name: string;
}

export interface Cell {
  day: string;
  done: boolean;
  future: boolean;
}

const HEADERS = { "Content-Type": "application/json", "X-HabitGit": "1" };

export async function fetchHabits(): Promise<Habit[]> {
  const res = await fetch("/api/habits");
  if (!res.ok) throw new Error(`Could not load habits (${res.status})`);
  return res.json();
}

export async function fetchYear(habitId: string, year: number): Promise<Cell[]> {
  const res = await fetch(`/api/habits/${habitId}/year/${year}`);
  if (!res.ok) throw new Error(`Could not load ${year} (${res.status})`);
  return res.json();
}

export async function setDay(habitId: string, day: string, done: boolean): Promise<void> {
  const res = await fetch(`/api/habits/${habitId}/days/${day}`, {
    method: "PUT",
    headers: HEADERS,
    body: JSON.stringify({ done }),
  });
  if (!res.ok) throw new Error(`Could not save (${res.status})`);
}
