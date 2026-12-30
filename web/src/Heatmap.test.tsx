// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type HeatCell, Heatmap } from "./Heatmap";

afterEach(cleanup);

const cells: HeatCell[] = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"].map((day) => ({
  day,
  shape: "outline",
  title: `${day} · not done`,
}));

describe("Heatmap keyboard use", () => {
  it("has one tab stop and moves focus with arrow keys", () => {
    render(
      <Heatmap label="Reading heatmap" cells={cells} selected={null} focusDefault="2026-12-29" onSelect={vi.fn()} />,
    );
    const tabbable = screen.getAllByRole("button").filter((el) => el.tabIndex === 0);
    expect(tabbable).toHaveLength(1);
    expect(tabbable[0].getAttribute("data-day")).toBe("2026-12-29");

    fireEvent.keyDown(tabbable[0], { key: "ArrowRight" });
    expect(document.activeElement?.getAttribute("data-day")).toBe("2026-12-30");
    fireEvent.keyDown(document.activeElement as Element, { key: "ArrowDown" });
    expect(document.activeElement?.getAttribute("data-day")).toBe("2026-12-31");
  });

  it("selects a day with Enter and with a click", () => {
    const onSelect = vi.fn();
    render(
      <Heatmap label="Reading heatmap" cells={cells} selected={null} focusDefault="2026-12-28" onSelect={onSelect} />,
    );
    const day = screen.getByRole("button", { name: "2026-12-30 · not done" });
    fireEvent.keyDown(day, { key: "Enter" });
    fireEvent.click(day);
    expect(onSelect).toHaveBeenNthCalledWith(1, "2026-12-30");
    expect(onSelect).toHaveBeenNthCalledWith(2, "2026-12-30");
  });
});
