import Link from "next/link";
import type { ReactNode } from "react";

interface Props {
  href: string;
  /** Left-hand label - a day name in the chooser, a venue name in EndedNotice. */
  primary: string;
  /** Right-hand detail - a start time in the chooser, "{area} · {miles} mi" in
   *  EndedNotice. A node rather than a string since it differs in shape, not
   *  just content, between the two call sites. */
  detail: ReactNode;
}

/** One row in a list of quiz links - QuizChooser and EndedNotice both render
 *  this exact row, differing only in what goes in each slot. */
export default function QuizLinkRow({ href, primary, detail }: Props) {
  return (
    <Link
      href={href}
      className="flex items-baseline justify-between gap-3 rounded-lg surface-raised px-3 py-2 hover:surface-pressable transition-colors"
    >
      <span className="text-[13px] text-chalk">{primary}</span>
      <span className="text-[11px] text-chalk-dim">{detail}</span>
    </Link>
  );
}
