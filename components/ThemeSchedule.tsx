import { formatShort } from "@/lib/dates";
import type { UpcomingTheme } from "@/lib/status";

interface Props {
  themes: UpcomingTheme[];
}

/**
 * The forward theme schedule. A planning tool, not a footnote - people pick
 * the night they are good at.
 *
 * Renders nothing for zero or one theme: with one, the status strip has
 * already said it, and repeating it would just be noise.
 */
export default function ThemeSchedule({ themes }: Props) {
  if (themes.length < 2) return null;

  return (
    <div className="mb-4">
      <p className="font-display text-[10px] tracking-[1.5px] uppercase text-chalk-dim mb-2">
        Coming up
      </p>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-chalk-dim">
        {themes.map((t) => (
          <li key={t.date.toISOString()}>
            <span className="text-chalk">
              {formatShort(t.date).replace(/^\w+ /, "")}
            </span>
            {": "}
            {t.theme}
          </li>
        ))}
      </ul>
    </div>
  );
}
