import { type KeyboardEvent, useId, useMemo, useRef, useState } from "react";
import { layoutDays } from "./layout";

// Shape carries the meaning as well as colour: filled, hatched, outlined, dotted or faint.
export type Shape = "filled" | "hatched" | "outline" | "dashed" | "dot" | "faint";

export interface HeatCell {
  day: string;
  shape: Shape;
  fill?: string;
  title: string;
  disabled?: boolean;
}

const CELL = 13;
const GAP = 4;
const STEP = CELL + GAP;
const LABEL_ROOM = 18;

interface Props {
  label: string;
  cells: HeatCell[];
  selected: string | null;
  focusDefault: string;
  onSelect: (day: string) => void;
}

export function Heatmap({ label, cells, selected, focusDefault, onSelect }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const hatchId = `hatch-${useId().replace(/:/g, "")}`;
  const { placed, columns } = useMemo(() => layoutDays(cells.map((c) => c.day)), [cells]);
  const [focusState, setFocusDay] = useState(focusDefault);
  const index = new Map(cells.map((c, i) => [c.day, i]));
  // Roving focus: exactly one day is in the tab order, falling back to a valid day.
  const focusDay = index.has(focusState) ? focusState : index.has(focusDefault) ? focusDefault : (cells[0]?.day ?? "");

  function move(day: string, delta: number) {
    const i = index.get(day);
    if (i === undefined) return;
    const next = cells[Math.min(cells.length - 1, Math.max(0, i + delta))];
    setFocusDay(next.day);
    svgRef.current?.querySelector<SVGGElement>(`g[data-day="${next.day}"]`)?.focus();
  }

  function onKey(event: KeyboardEvent, day: string) {
    const keys: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (event.key in keys) {
      event.preventDefault();
      move(day, keys[event.key]);
    } else if (event.key === "Home") {
      event.preventDefault();
      move(day, -(index.get(day) ?? 0));
    } else if (event.key === "End") {
      event.preventDefault();
      move(day, cells.length - 1 - (index.get(day) ?? 0));
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(day);
    }
  }

  const width = columns * STEP;
  const height = LABEL_ROOM + 7 * STEP;
  const monthStarts = placed.filter((p) => p.day.endsWith("-01") || p === placed[0]);

  return (
    <div className="overflow-x-auto pb-2">
      <svg
        ref={svgRef}
        role="group"
        aria-label={label}
        viewBox={`0 0 ${width} ${height}`}
        className="block h-auto w-full min-w-[720px]"
      >
        <defs>
          <pattern id={hatchId} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="4" className="stroke-stone-400 dark:stroke-zinc-500" strokeWidth="1.2" />
          </pattern>
        </defs>
        {monthStarts.map(({ day, col }) => (
          <text
            key={`m-${day}`}
            x={col * STEP}
            y={11}
            className="fill-stone-500 text-[10px] dark:fill-zinc-400"
          >
            {monthName(day)}
          </text>
        ))}
        <g transform={`translate(0 ${LABEL_ROOM})`}>
        {placed.map(({ day, col, row }) => {
          const cell = cells[index.get(day) ?? 0];
          const x = col * STEP;
          const y = row * STEP;
          const isSelected = selected === day;
          const isFocus = focusDay === day;
          return (
            <g
              key={day}
              role="button"
              tabIndex={isFocus ? 0 : -1}
              data-day={day}
              aria-label={cell.title}
              aria-pressed={isSelected}
              aria-disabled={cell.disabled || undefined}
              className="cursor-pointer outline-none focus-visible:[&>*:first-child]:stroke-2"
              onClick={() => onSelect(day)}
              onFocus={() => setFocusDay(day)}
              onKeyDown={(e) => onKey(e, day)}
            >
              <title>{cell.title}</title>
              <CellShape shape={cell.shape} fill={cell.fill} x={x} y={y} hatchId={hatchId} />
              {isSelected && (
                <rect
                  x={x - 2}
                  y={y - 2}
                  width={CELL + 4}
                  height={CELL + 4}
                  rx={4}
                  fill="none"
                  strokeWidth={2}
                  className="stroke-stone-900 dark:stroke-zinc-100"
                />
              )}
              {/* Larger invisible target so small cells are easy to click on touch screens. */}
              <rect x={x - 2} y={y - 2} width={CELL + 4} height={CELL + 4} fill="transparent" />
            </g>
          );
        })}
        </g>
      </svg>
    </div>
  );
}

function CellShape({
  shape,
  fill,
  x,
  y,
  hatchId,
}: {
  shape: Shape;
  fill?: string;
  x: number;
  y: number;
  hatchId: string;
}) {
  const common = { x, y, width: CELL, height: CELL, rx: 3 };
  switch (shape) {
    case "filled":
      return <rect {...common} className={fill ?? "fill-stone-300"} />;
    case "hatched":
      return (
        <rect {...common} fill={`url(#${hatchId})`} className="stroke-stone-400 dark:stroke-zinc-500" strokeWidth={1} />
      );
    case "outline":
      return <rect {...common} fill="none" className="stroke-stone-400 dark:stroke-zinc-500" strokeWidth={1} />;
    case "dashed":
      return (
        <rect
          {...common}
          fill="none"
          className="stroke-stone-900 dark:stroke-zinc-100"
          strokeWidth={2}
          strokeDasharray="3 2"
        />
      );
    case "faint":
      return (
        <rect {...common} className="fill-stone-100 stroke-stone-200 dark:fill-zinc-800/60 dark:stroke-zinc-700" strokeWidth={1} />
      );
    case "dot":
      return <circle cx={x + CELL / 2} cy={y + CELL / 2} r={1.6} className="fill-stone-400 dark:fill-zinc-500" />;
  }
}

function monthName(day: string): string {
  return new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { month: "short" });
}
