import type { ReactNode } from "react";

export const BUTTON =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-medium transition-colors " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 " +
  "dark:focus-visible:outline-zinc-100 disabled:opacity-50 disabled:pointer-events-none";

export const BUTTON_QUIET = `${BUTTON} border border-stone-300 bg-white text-stone-900 hover:bg-stone-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800`;

export const BUTTON_PRIMARY = `${BUTTON} bg-stone-900 text-white hover:bg-stone-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300`;

export const INPUT =
  "w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-stone-900 focus-visible:outline-2 " +
  "focus-visible:outline-offset-2 focus-visible:outline-stone-900 dark:border-zinc-700 dark:bg-zinc-900 " +
  "dark:text-zinc-100 dark:focus-visible:outline-zinc-100";

export const CARD =
  "overflow-hidden rounded-2xl border border-stone-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900";

export function Skeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" aria-live="polite" className="space-y-4 p-1">
      <p className="sr-only">{label}</p>
      <div className="h-32 animate-pulse rounded-2xl bg-stone-200 motion-reduce:animate-none dark:bg-zinc-800" />
      <div className="h-40 animate-pulse rounded-2xl bg-stone-200 motion-reduce:animate-none dark:bg-zinc-800" />
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className={`${CARD} border-rose-300 dark:border-rose-800`}>
      <p className="font-medium text-rose-800 dark:text-rose-300">Something went wrong</p>
      <p className="mt-1 text-sm text-stone-700 dark:text-zinc-300">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className={`${BUTTON_QUIET} mt-4`}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-stone-300 p-8 text-center dark:border-zinc-700">
      <p className="font-medium">{title}</p>
      {children && <div className="mt-2 text-sm text-stone-600 dark:text-zinc-400">{children}</div>}
    </div>
  );
}
