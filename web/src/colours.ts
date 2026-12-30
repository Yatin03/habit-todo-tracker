// Full class names only: Tailwind finds them by scanning these literal strings.
export const COLOUR_KEYS = ["teal", "indigo", "amber", "rose", "sky", "violet"] as const;

export const COLOUR_CLASSES: Record<
  string,
  { label: string; fill: string; swatch: string; soft: string; text: string }
> = {
  teal: {
    label: "Teal",
    fill: "fill-teal-500",
    swatch: "bg-teal-500",
    soft: "bg-teal-100 text-teal-900 dark:bg-teal-900/40 dark:text-teal-100",
    text: "text-teal-800 dark:text-teal-300",
  },
  indigo: {
    label: "Indigo",
    fill: "fill-indigo-500",
    swatch: "bg-indigo-500",
    soft: "bg-indigo-100 text-indigo-900 dark:bg-indigo-900/40 dark:text-indigo-100",
    text: "text-indigo-800 dark:text-indigo-300",
  },
  amber: {
    label: "Amber",
    fill: "fill-amber-500",
    swatch: "bg-amber-500",
    soft: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100",
    text: "text-amber-800 dark:text-amber-300",
  },
  rose: {
    label: "Rose",
    fill: "fill-rose-500",
    swatch: "bg-rose-500",
    soft: "bg-rose-100 text-rose-900 dark:bg-rose-900/40 dark:text-rose-100",
    text: "text-rose-800 dark:text-rose-300",
  },
  sky: {
    label: "Sky",
    fill: "fill-sky-500",
    swatch: "bg-sky-500",
    soft: "bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-100",
    text: "text-sky-800 dark:text-sky-300",
  },
  violet: {
    label: "Violet",
    fill: "fill-violet-500",
    swatch: "bg-violet-500",
    soft: "bg-violet-100 text-violet-900 dark:bg-violet-900/40 dark:text-violet-100",
    text: "text-violet-800 dark:text-violet-300",
  },
};

export function colourOf(key: string) {
  return COLOUR_CLASSES[key] ?? COLOUR_CLASSES.teal;
}

/** Overall heatmap ramp, index = intensity 0 to 4. */
export const OVERALL_RAMP = [
  "fill-stone-200 dark:fill-zinc-800",
  "fill-teal-200 dark:fill-teal-900",
  "fill-teal-400 dark:fill-teal-700",
  "fill-teal-600 dark:fill-teal-500",
  "fill-teal-800 dark:fill-teal-300",
];
