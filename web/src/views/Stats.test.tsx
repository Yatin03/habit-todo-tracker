// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, type Dashboard, type MonthData, type YearData } from "../api";
import { Stats } from "./Stats";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const now = new Date();
const year = now.getFullYear();
const month = now.getMonth() + 1;
const pad = (n: number) => String(n).padStart(2, "0");
const today = `${year}-${pad(month)}-${pad(now.getDate())}`;
const daysInMonth = new Date(year, month, 0).getDate();

const dashboard: Dashboard = { today, habits: [], overall_rate_30: null, tasks: [] };
const monthData: MonthData = {
  year,
  month,
  today,
  days: Array.from({ length: daysInMonth }, (_, i) => `${year}-${pad(month)}-${pad(i + 1)}`),
  totals: Array.from({ length: daysInMonth }, () => 0),
  habits: [],
};
const yearData: YearData = { year, today, days: [] };

describe("Stats", () => {
  it("shows the score sheet for the chosen month and hides it for the whole year", async () => {
    vi.spyOn(api, "year").mockResolvedValue(yearData);
    vi.spyOn(api, "month").mockResolvedValue(monthData);
    render(<Stats dashboard={dashboard} onSetDay={vi.fn()} />);

    expect(await screen.findByRole("heading", { name: /Score sheet/ })).toBeTruthy();

    await userEvent.selectOptions(screen.getByLabelText("Month"), "0");
    await waitFor(() => expect(screen.queryByRole("heading", { name: /Score sheet/ })).toBeNull());
  });

  it("filters to a single day and shows its tick panel", async () => {
    vi.spyOn(api, "year").mockResolvedValue(yearData);
    vi.spyOn(api, "month").mockResolvedValue(monthData);
    render(<Stats dashboard={dashboard} onSetDay={vi.fn()} />);

    const dayInput = screen.getByLabelText("Day") as HTMLInputElement;
    await userEvent.type(dayInput, `${year}-${pad(month)}-01`);
    await waitFor(() => expect(dayInput.value).toBe(`${year}-${pad(month)}-01`));
    expect(screen.getByRole("button", { name: "Clear day" })).toBeTruthy();
  });

  it("keeps the old Year heatmap reachable on this page", async () => {
    vi.spyOn(api, "year").mockResolvedValue(yearData);
    vi.spyOn(api, "month").mockResolvedValue(monthData);
    render(<Stats dashboard={dashboard} onSetDay={vi.fn()} />);
    expect(await screen.findByRole("heading", { name: String(year) })).toBeTruthy();
  });
});
