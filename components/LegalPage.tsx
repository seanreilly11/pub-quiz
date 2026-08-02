import Link from 'next/link';
import Header from './Header';
import { formatDateWithYear, parseISODate } from '@/lib/dates';

interface Props {
  title: string;
  /** ISO 'YYYY-MM-DD'. */
  updated: string;
  children: React.ReactNode;
}

/** Shared chrome for the legal pages (privacy, cookies, terms) — three
 *  near-identical pages differ only in their words, per the CLAUDE.md
 *  duplication rule. */
export default function LegalPage({ title, updated, children }: Props) {
  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-6">
        <Link href="/" className="text-[12px] text-chalk-dim hover:text-chalk mb-4 inline-block transition-colors">
          ← All quizzes
        </Link>
        <h1 className="font-display text-[18px] tracking-[1px] uppercase text-chalk mb-1">
          {title}
        </h1>
        {/* With the year: unlike a trust badge, a policy's last-updated date
            can be years old, and "2 Aug" alone would say nothing. */}
        <p className="text-[11px] text-chalk-dim mb-6">
          Last updated {formatDateWithYear(parseISODate(updated))}
        </p>
        <div className="flex flex-col gap-4 text-[13px] text-chalk-dim leading-relaxed">
          {children}
        </div>
      </main>
    </div>
  );
}
