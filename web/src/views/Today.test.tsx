// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HabitView } from "../api";
import { Today } from "./Today";

afterEach(cleanup);

const habit: HabitView = {
  id: "reading",
  name: "Reading",
  icon: "book",
  colour: "teal",
  archived: false,
  schedule: { type: "daily" },
  scheduled_today: true,
  done_today: false,
  current_streak: 3,
  longest_streak: 3,
  rate_30: 0.5,
  week: null,
};

describe("Today", () => {
  it("ticks with one click and says so in words", async () => {
    const onTick = vi.fn();
    render(<Today habits={[habit]} today="2026-12-30" onTick={onTick} />);
    expect(screen.getByText("3 days in a row")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Tick Reading" }));
    expect(onTick).toHaveBeenCalledWith(habit, true);
  });

  it("shows done as text and offers undo", async () => {
    const onTick = vi.fn();
    render(<Today habits={[{ ...habit, done_today: true }]} today="2026-12-30" onTick={onTick} />);
    expect(screen.getByText("Done today")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Done today" }).getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onTick).toHaveBeenCalledWith(expect.objectContaining({ id: "reading" }), false);
  });

  it("shows a designed empty state when there are no habits", () => {
    render(<Today habits={[]} today="2026-12-30" onTick={vi.fn()} />);
    expect(screen.getByText("No habits yet")).toBeTruthy();
  });
});
