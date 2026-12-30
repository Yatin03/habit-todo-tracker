// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MonthData } from "../api";
import { MonthView } from "./Month";

afterEach(cleanup);

// 2026-12: the 3rd is done, the 4th missed, the 30th is today (open), the 31st upcoming.
const days = Array.from({ length: 31 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`);
const states = days.map((_, i) => (i === 2 ? "done" : i === 29 ? "open" : i === 30 ? "future" : "missed"));
const data: MonthData = {
  year: 2026,
  month: 12,
  today: "2026-12-30",
  days,
  totals: days.map((_, i) => (i === 2 ? 1 : 0)),
  habits: [{ id: "reading", name: "Reading", icon: "book", colour: "teal", done_count: 1, states: states as never }],
};

describe("MonthView", () => {
  it("shows one row per habit with a done count and daily totals", () => {
    render(<MonthView data={data} onToggle={vi.fn()} onMonth={vi.fn()} />);
    const row = screen.getByRole("rowheader", { name: "Reading" }).closest("tr") as HTMLElement;
    expect(within(row).getByText("1", { exact: true })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Done" })).toBeTruthy();
  });

  it("ticks and unticks from a day square", async () => {
    const onToggle = vi.fn();
    render(<MonthView data={data} onToggle={onToggle} onMonth={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Reading, day 4: not done. Press to tick" }));
    expect(onToggle).toHaveBeenLastCalledWith("reading", "2026-12-04", true);
    await userEvent.click(screen.getByRole("button", { name: "Reading, day 3: done. Press to untick" }));
    expect(onToggle).toHaveBeenLastCalledWith("reading", "2026-12-03", false);
  });

  it("does not offer upcoming days as buttons", () => {
    render(<MonthView data={data} onToggle={vi.fn()} onMonth={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /day 31/ })).toBeNull();
    expect(screen.getByLabelText("Reading, day 31: upcoming")).toBeTruthy();
  });

  it("moves between months", async () => {
    const onMonth = vi.fn();
    render(<MonthView data={data} onToggle={vi.fn()} onMonth={onMonth} />);
    await userEvent.click(screen.getByRole("button", { name: "← Previous" }));
    expect(onMonth).toHaveBeenCalledWith(-1);
  });

  it("explains an empty month when there are no habits", () => {
    render(<MonthView data={{ ...data, habits: [], totals: days.map(() => 0) }} onToggle={vi.fn()} onMonth={vi.fn()} />);
    expect(screen.getByText("Add a habit in Manage to see it here.")).toBeTruthy();
  });
});
