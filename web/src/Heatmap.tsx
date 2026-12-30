import { useMemo } from "react";
import type { Cell } from "./api";
import { layout } from "./layout";

const SIZE = 12;
const GAP = 3;

interface Props {
  name: string;
  cells: Cell[];
  onToggle: (day: string, done: boolean) => void;
}

export function Heatmap({ name, cells, onToggle }: Props) {
  const { placed, columns } = useMemo(() => layout(cells), [cells]);
  const width = columns * (SIZE + GAP);
  const height = 7 * (SIZE + GAP);

  return (
    <svg
      role="grid"
      aria-label={`${name} heatmap for the year`}
      viewBox={`0 0 ${width} ${height}`}
      className="w-full max-w-4xl"
    >
      {placed.map((c) => {
        const label = `${c.day}: ${c.future ? "upcoming" : c.done ? "done" : "not done"}`;
        const x = c.col * (SIZE + GAP);
        const y = c.row * (SIZE + GAP);
        const base = {
          x,
          y,
          width: SIZE,
          height: SIZE,
          rx: 3,
          tabIndex: c.future ? -1 : 0,
          role: "gridcell" as const,
          "aria-label": label,
        };
        if (c.future) {
          return (
            <rect key={c.day} {...base} fill="none" className="stroke-zinc-300 dark:stroke-zinc-700" strokeDasharray="2 2" />
          );
        }
        return (
          <rect
            key={c.day}
            {...base}
            className={c.done ? "fill-teal-500 cursor-pointer" : "fill-zinc-200 dark:fill-zinc-800 cursor-pointer"}
            onClick={() => onToggle(c.day, !c.done)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onToggle(c.day, !c.done);
              }
            }}
          >
            <title>{label}</title>
          </rect>
        );
      })}
    </svg>
  );
}
