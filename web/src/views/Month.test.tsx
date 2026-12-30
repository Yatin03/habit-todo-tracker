// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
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
  it("lists every day with its habits and a done count", () => {
    render(<MonthView data={data} onToggle={vi.fn()} onMonth={vi.fn()} />);
    expect(screen.getAllByRole("listitem").length).toBeGreaterThanOrEqual(31);
    expect(screen.getAllByText("1 of 1 done", { selector: "p" }).length).toBeGreaterThan(0);
    expect(screen.getByText("Today")).toBeTruthy();
  });

  it("ticks and unticks from a day square", async () => {
    const onToggle = vi.fn();
    render(<MonthView data={data} onToggle={onToggle} onMonth={vi.fn()} />);
    const first = document.querySelector('button[data-day="2026-12-01"]') as HTMLElement;
    await userEvent.click(first);
    expect(onToggle).toHaveBeenLastCalledWith("reading", "2026-12-01", true);
    const done = document.querySelector('button[data-day="2026-12-03"]') as HTMLElement;
    await userEvent.click(done);
    expect(onToggle).toHaveBeenLastCalledWith("reading", "2026-12-03", false);
  });

  it("fills one score square per recorded day, in the row for that day's count", () => {
    const { container } = render(<MonthView data={data} onToggle={vi.fn()} onMonth={vi.fn()} />);
    // Days 1 to 30 are recorded (30 is today); the 31st is upcoming, so it has no square.
    expect(container.querySelectorAll(".score-fill").length).toBe(30);
    const row = Array.from(container.querySelectorAll("tbody tr")).find(
      (tr) => tr.querySelector("th")?.textContent === "1",
    );
    // Day 3 had one habit done, so its square sits in the row labelled 1.
    expect(row?.querySelectorAll("td")[2].querySelector(".score-fill")).not.toBeNull();
  });

  it("does not offer upcoming days as buttons", () => {
    render(<MonthView data={data} onToggle={vi.fn()} onMonth={vi.fn()} />);
    const upcoming = document.querySelector('button[data-day="2026-12-31"]') as HTMLButtonElement;
    expect(upcoming.disabled).toBe(true);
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
