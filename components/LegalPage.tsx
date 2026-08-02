import PageShell from './PageShell';
import { formatDateWithYear, parseISODate } from '@/lib/dates';

interface Props {
  title: string;
  /** ISO 'YYYY-MM-DD'. */
  updated: string;
  children: React.ReactNode;
}

/** The legal pages (privacy, cookies, terms) — three near-identical pages
 *  differ only in their words, per the CLAUDE.md duplication rule. Page chrome
 *  itself lives in PageShell, shared with the quiz routes. */
export default function LegalPage({ title, updated, children }: Props) {
  return (
    <PageShell>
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
    </PageShell>
  );
}
