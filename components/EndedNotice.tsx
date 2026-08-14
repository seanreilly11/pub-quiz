import QuizLinkRow from "./QuizLinkRow";
import { nearestLive } from "@/lib/nearby";
import { formatBadgeDate, lastCheckedDate } from "@/lib/trust";
import { DAY_FULL } from "@/lib/days";
import { eventPath } from "@/lib/urls";
import type { TriviaVenue } from "@/lib/types";

interface Props {
  venue: TriviaVenue;
}

/**
 * Shown instead of a 404 when a quiz has ended. A 404 throws away accumulated
 * SEO equity and gives someone searching for the pub's quiz a dead end - the
 * exact experience this product exists to prevent.
 */
export default function EndedNotice({ venue }: Props) {
  const alternatives = nearestLive(venue, 5);
  const last = formatBadgeDate(lastCheckedDate(venue.verification));

  return (
    <section className="rounded-xl border border-line ground-panel p-5">
      <h2 className="font-display text-[15px] tracking-[1px] uppercase text-chalk mb-2">
        This quiz has ended
      </h2>
      <p className="text-[13px] text-chalk-dim leading-relaxed mb-5">
        {venue.name} stopped running their {DAY_FULL[venue.day]} quiz.
        {last ? ` Last confirmed ${last}.` : ""}
      </p>

      <p className="font-display text-[10px] tracking-[1.5px] uppercase text-chalk-dim mb-2">
        Here&apos;s what&apos;s nearby
      </p>
      <ul className="flex flex-col gap-1.5">
        {alternatives.map((v) => (
          <li key={v.id}>
            <QuizLinkRow
              href={eventPath(v)}
              primary={v.name}
              detail={`${v.area} · ${v._distanceMiles.toFixed(1)} mi`}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
