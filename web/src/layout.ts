export interface Placed {
  day: string;
  col: number;
  row: number;
}

/** Monday = row 0, one column per week, for `YYYY-MM-DD` day keys in order. Pure. */
export function layoutDays(days: string[]): { placed: Placed[]; columns: number } {
  const placed: Placed[] = [];
  let col = 0;
  days.forEach((day, i) => {
    const d = new Date(`${day}T00:00:00`);
    const row = (d.getDay() + 6) % 7;
    if (i > 0 && row === 0) col += 1;
    placed.push({ day, col, row });
  });
  return { placed, columns: col + 1 };
}
