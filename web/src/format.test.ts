import { describe, expect, it } from "vitest";
import type { HabitView } from "./api";
import { dateKey, fromKey, percent, scheduleLabel, streakText } from "./format";

const base: HabitView = {
  id: "reading",
  name: "Reading",
  icon: "book",
  colour: "teal",
  archived: false,
  ended: false,
  schedule: { type: "daily" },
  scheduled_today: true,
  done_today: false,
  current_streak: 0,
  longest_streak: 0,
  rate_30: null,
  week: null,
};

describe("format", () => {
  it("builds local date keys that round-trip", () => {
    const d = new Date(2028, 1, 29, 23, 59);
    expect(dateKey(d)).toBe("2028-02-29");
    expect(dateKey(fromKey("2028-02-29"))).toBe("2028-02-29");
  });

  it("describes each schedule type", () => {
    expect(scheduleLabel({ type: "daily" })).toBe("Every day");
    expect(scheduleLabel({ type: "weekdays", days: ["mon", "wed", "fri"] })).toBe("Mon, Wed, Fri");
    expect(scheduleLabel({ type: "per_week", times: 3 })).toBe("3 times a week");
  });

  it("uses words for streaks, not only numbers", () => {
    expect(streakText(base)).toBe("No streak yet");
    expect(streakText({ ...base, current_streak: 1 })).toBe("1 day in a row");
    expect(streakText({ ...base, current_streak: 12 })).toBe("12 days in a row");
    expect(
      streakText({ ...base, schedule: { type: "per_week", times: 3 }, week: { done: 2, target: 3 }, current_streak: 4 }),
    ).toBe("2 of 3 this week · 4 weeks in a row");
  });

  it("says no data instead of 0% when nothing is owed yet", () => {
    expect(percent(null)).toBe("No data yet");
    expect(percent(0.456)).toBe("46%");
  });
});
