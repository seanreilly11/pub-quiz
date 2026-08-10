import Link from "next/link";
import { Users } from "lucide-react";

export default function Header() {
  return (
    <header className="bg-bottle border-b border-line h-[52px] flex items-center justify-between px-4 md:px-5 flex-shrink-0 z-10">
      {/* Logo: two overlapping rings for "Round Two", clickable back to home. */}
      <Link
        href="/"
        aria-label="Round Two — home"
        className="flex items-center gap-2.5 group -ml-0.5 rounded-md"
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 32 32"
          className="text-brass group-hover:text-brass-soft transition-colors"
          aria-hidden="true"
        >
          <circle
            cx="12"
            cy="16"
            r="8.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
          />
          <circle
            cx="20"
            cy="16"
            r="8.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
          />
        </svg>
        <span className="font-display font-bold text-xl tracking-[2px] text-brass group-hover:text-brass-soft uppercase transition-colors">
          Round Two
        </span>
        <span className="hidden md:inline text-chalk-dim text-sm">
          London pub quiz nights
        </span>
      </Link>

      <Link
        href="/meet"
        className="hidden md:flex items-center gap-2 text-chalk-dim text-sm border border-line rounded-md px-3 py-1.5 hover:border-brass hover:text-brass transition-colors"
      >
        <Users size={14} />
        Meet in the middle
      </Link>
    </header>
  );
}
