import { describe, expect, it } from "vitest";
import { layout } from "./layout";

const cell = (day: string) => ({ day, done: false, future: false });

describe("layout", () => {
  it("puts Monday in row 0 and starts a new column each Monday", () => {
    // 2026-12-28 is a Monday, 2027-01-04 is the following Monday.
    const days = ["2026-12-28", "2026-12-29", "2026-12-31", "2027-01-01", "2027-01-04"].map(cell);
    const { placed, columns } = layout(days);
    expect(placed.map((p) => [p.row, p.col])).toEqual([
      [0, 0],
      [1, 0],
      [3, 0],
      [4, 0],
      [0, 1],
    ]);
    expect(columns).toBe(2);
  });

  it("handles a leap day", () => {
    const { placed } = layout([cell("2028-02-28"), cell("2028-02-29")]);
    expect(placed[1].row).toBe((placed[0].row + 1) % 7);
  });
});
