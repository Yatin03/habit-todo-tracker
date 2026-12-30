import type { Cell } from "./api";

export interface Placed extends Cell {
  col: number;
  row: number;
}

// Monday = row 0. Pure so it can be unit tested.
export function layout(cells: Cell[]): { placed: Placed[]; columns: number } {
  const placed: Placed[] = [];
  let col = 0;
  cells.forEach((cell, i) => {
    const d = new Date(`${cell.day}T00:00:00`);
    const row = (d.getDay() + 6) % 7;
    if (i > 0 && row === 0) col += 1;
    placed.push({ ...cell, col, row });
  });
  return { placed, columns: col + 1 };
}
