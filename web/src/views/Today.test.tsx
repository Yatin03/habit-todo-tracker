// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HabitView, TaskView } from "../api";
import { Today } from "./Today";

afterEach(cleanup);

const habit: HabitView = {
  id: "reading",
  name: "Reading",
  icon: "book",
  colour: "teal",
  archived: false,
  ended: false,
  schedule: { type: "daily" },
  scheduled_today: true,
  done_today: false,
  current_streak: 3,
  longest_streak: 3,
  rate_30: 0.5,
  week: null,
};

const task = (over: Partial<TaskView>): TaskView => ({
  id: "t1",
  title: "Call the bank",
  due: "2026-12-30",
  done: false,
  expires: false,
  delay_days: 0,
  ...over,
});

function renderToday(overrides: Partial<Parameters<typeof Today>[0]> = {}) {
  const props = {
    habits: [habit],
    tasks: [] as TaskView[],
    today: "2026-12-30",
    onTick: vi.fn(),
    monthData: null,
    onAddTask: vi.fn(async () => {}),
    onTaskDone: vi.fn(),
    ...overrides,
  };
  render(<Today {...props} />);
  return props;
}

describe("Today", () => {
  it("ticks a habit with one click and says so in words", async () => {
    const { onTick } = renderToday();
    expect(screen.getByText("3 days in a row")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Tick Reading" }));
    expect(onTick).toHaveBeenCalledWith(habit, true);
  });

  it("shows done as text and offers undo", async () => {
    const { onTick } = renderToday({ habits: [{ ...habit, done_today: true }] });
    expect(screen.getByText((_, el) => el?.tagName === "SPAN" && el.children.length === 1 && el.textContent === "Done today")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onTick).toHaveBeenCalledWith(expect.objectContaining({ id: "reading" }), false);
  });

  it("adds a to-do for the chosen day", async () => {
    const { onAddTask } = renderToday();
    await userEvent.type(screen.getByLabelText("New to-do"), "Pay rent");
    await userEvent.click(screen.getByRole("button", { name: "Add to-do" }));
    expect(onAddTask).toHaveBeenCalledWith("Pay rent", "2026-12-30", true);
  });

  it("to-dos expire at the end of their day by default", async () => {
    const { onAddTask } = renderToday();
    expect((screen.getByRole("checkbox", { name: "Expires at end of day" }) as HTMLInputElement).checked).toBe(true);
    await userEvent.type(screen.getByLabelText("New to-do"), "Renew parking");
    await userEvent.click(screen.getByRole("button", { name: "Add to-do" }));
    expect(onAddTask).toHaveBeenCalledWith("Renew parking", "2026-12-30", true);
  });

  it("can turn expiry off for a to-do", async () => {
    const { onAddTask } = renderToday();
    await userEvent.type(screen.getByLabelText("New to-do"), "Pay rent");
    await userEvent.click(screen.getByRole("checkbox", { name: "Expires at end of day" }));
    await userEvent.click(screen.getByRole("button", { name: "Add to-do" }));
    expect(onAddTask).toHaveBeenCalledWith("Pay rent", "2026-12-30", false);
  });

  it("does not add an empty to-do", () => {
    renderToday();
    expect((screen.getByRole("button", { name: "Add to-do" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("puts late to-dos in a red Delayed section at the bottom, with the days late", () => {
    renderToday({ tasks: [task({ id: "a", title: "Send invoice", due: "2026-12-27", delay_days: 3 }), task({})] });
    const delayed = screen.getByRole("list", { name: "Delayed to-dos" });
    expect(delayed.textContent).toContain("Send invoice");
    expect(delayed.textContent).toContain("Delayed 3 days");
    // The section comes after the habits and to-do lists.
    const heading = screen.getByRole("heading", { name: /Delayed/ });
    expect(heading.compareDocumentPosition(screen.getByRole("heading", { name: /To-dos/ }))).toBe(
      Node.DOCUMENT_POSITION_PRECEDING,
    );
  });

  it("toggles a to-do with its checkbox", async () => {
    const { onTaskDone } = renderToday({ tasks: [task({})] });
    await userEvent.click(screen.getByRole("checkbox", { name: "Call the bank" }));
    expect(onTaskDone).toHaveBeenCalledWith(expect.objectContaining({ id: "t1" }), true);
  });

  it("shows a designed empty state when there are no habits", () => {
    renderToday({ habits: [] });
    expect(screen.getByText("No habits yet")).toBeTruthy();
  });
});
