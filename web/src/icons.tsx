import {
  BookOpen,
  Code,
  Coffee,
  Droplet,
  Dumbbell,
  Footprints,
  Heart,
  Leaf,
  Moon,
  Music,
  PenLine,
  Sun,
  type LucideIcon,
} from "lucide-react";

export const ICONS: Record<string, { label: string; Icon: LucideIcon }> = {
  book: { label: "Book", Icon: BookOpen },
  droplet: { label: "Water", Icon: Droplet },
  dumbbell: { label: "Exercise", Icon: Dumbbell },
  moon: { label: "Sleep", Icon: Moon },
  pen: { label: "Writing", Icon: PenLine },
  heart: { label: "Health", Icon: Heart },
  code: { label: "Code", Icon: Code },
  sun: { label: "Morning", Icon: Sun },
  leaf: { label: "Nature", Icon: Leaf },
  music: { label: "Music", Icon: Music },
  coffee: { label: "Coffee", Icon: Coffee },
  footprints: { label: "Walk", Icon: Footprints },
};

export function HabitIcon({ name, className }: { name: string; className?: string }) {
  const entry = ICONS[name] ?? ICONS.book;
  return <entry.Icon aria-hidden="true" className={className ?? "size-5"} />;
}
