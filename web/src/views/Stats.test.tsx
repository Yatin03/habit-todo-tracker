// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, type Dashboard, type MonthData, type YearData } from "../api";
import { Stats } from "./Stats";

const pad = (n: number) => String(n).padStart(2, "0");
const today = "2026-12-30";
const dashboard: Dashboard = { today, habits: [], overall_rate_30: null, tasks: [] };
const monthData: MonthData = {
  year: 2026,
  month: 12,
  today,
  days: Array.from({ length: 31 }, (_, i) => `2026-12-${pad(i + 1)}`),
  totals: Array.from({ length: 31 }, () => 0),
  habits: [],
};
const yearData: YearData = { year: 2026, today, days: [] };

beforeEach(() => {
  vi.spyOn(api, "year").mockResolvedValue(yearData);
  vi.spyOn(api, "month").mockResolvedValue(monthData);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderStats() {
  render(<Stats dashboard={dashboard} onSetDay={vi.fn()} />);
}

describe("Stats tabs", () => {
  it("opens on Overview with this month's score sheet", async () => {
    renderStats();
    expect(screen.getByRole("tab", { name: "Overview", selected: true })).toBeTruthy();
    expect(screen.getByText("Overall, last 30 days")).toBeTruthy();
    expect(await screen.findByRole("heading", { name: /Score sheet · December 2026/ })).toBeTruthy();
    for (const name of ["Year", "Month", "Day"]) expect(screen.getByRole("tab", { name })).toBeTruthy();
  });

  it("Month tab shows a month filter and that month's score sheet", async () => {
    renderStats();
    await userEvent.click(screen.getByRole("tab", { name: "Month" }));
    expect(screen.getByRole("group", { name: "Choose a month" })).toBeTruthy();
    expect(await screen.findByRole("heading", { name: /Score sheet · December 2026/ })).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText("Month", { selector: "select" }), "11");
    await waitFor(() => expect(api.month).toHaveBeenLastCalledWith(2026, 11));
  });

  it("Year tab shows the year heatmap", async () => {
    renderStats();
    await userEvent.click(screen.getByRole("tab", { name: "Year" }));
    expect(await screen.findByRole("heading", { name: "2026" })).toBeTruthy();
  });

  it("Day tab has a day filter with previous and next controls", async () => {
    renderStats();
    await userEvent.click(screen.getByRole("tab", { name: "Day" }));
    const input = screen.getByLabelText("Day", { selector: "input" }) as HTMLInputElement;
    expect(input.value).toBe(today);
    expect((screen.getByRole("button", { name: "Next day →" }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "← Previous day" }));
    await waitFor(() => expect((screen.getByLabelText("Day", { selector: "input" }) as HTMLInputElement).value).toBe("2026-12-29"));
  });
});
