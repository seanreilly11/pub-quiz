import Link from 'next/link';
import { nearestLive } from '@/lib/nearby';
import { formatBadgeDate } from '@/lib/trust';
import { DAY_FULL } from '@/lib/days';
import { eventPath } from '@/lib/urls';
import type { TriviaVenue } from '@/lib/types';

interface Props {
  venue: TriviaVenue;
}

/**
 * Shown instead of a 404 when a quiz has ended. A 404 throws away accumulated
 * SEO equity and gives someone searching for the pub's quiz a dead end — the
 * exact experience this product exists to prevent.
 */
export default function EndedNotice({ venue }: Props) {
  const alternatives = nearestLive(venue, 5);
  const last = formatBadgeDate(venue.verification.confirmedDate ?? venue.verification.foundDate);

  return (
    <section className="rounded-xl border border-line bg-bottle p-5">
      <h2 className="font-display text-[15px] tracking-[1px] uppercase text-chalk mb-2">
        This quiz has ended
      </h2>
      <p className="text-[13px] text-chalk-dim leading-relaxed mb-5">
        {venue.name} stopped running their {DAY_FULL[venue.day]} quiz.
        {last ? ` Last confirmed ${last}.` : ''}
      </p>

      <p className="font-display text-[10px] tracking-[1.5px] uppercase text-chalk-dim mb-2">
        Here&apos;s what&apos;s nearby
      </p>
      <ul className="flex flex-col gap-1.5">
        {alternatives.map(v => (
          <li key={v.id}>
            <Link
              href={eventPath(v)}
              className="flex items-baseline justify-between gap-3 rounded-lg bg-ink px-3 py-2 hover:bg-bottle2 transition-colors"
            >
              <span className="text-[13px] text-chalk">{v.name}</span>
              <span className="text-[11px] text-chalk-dim">
                {v.area} · {v._distanceMiles.toFixed(1)} mi
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
