import Link from 'next/link';
import { DAY_FULL } from '@/lib/days';
import { eventPath } from '@/lib/urls';
import { formatAddress } from '@/lib/address';
import type { TriviaVenue } from '@/lib/types';

interface Props {
  quizzes: TriviaVenue[];
}

const WORDS = ['no', 'one', 'two', 'three', 'four'];

/** 'two' reads better than '2' in a sentence, but only while the number is
 *  small enough to have a familiar word. Beyond that, digits. */
function count(n: number): string {
  return WORDS[n] ?? String(n);
}

/**
 * Shown at `/quiz/[city]/[venue]` when a pub runs more than one quiz.
 *
 * The venue-level URL is what a landlord's email or a pub's own site links to,
 * so it has to land somewhere useful rather than guessing which quiz was meant.
 */
export default function QuizChooser({ quizzes }: Props) {
  const pub = quizzes[0];

  return (
    <section className="rounded-xl border border-line bg-bottle p-5">
      <h1 className="font-display text-[15px] tracking-[1px] uppercase text-chalk mb-1">
        {pub.name} runs {count(quizzes.length)} quizzes
      </h1>
      <p className="text-[12px] text-chalk-dim mb-5">{formatAddress(pub)}</p>

      <ul className="flex flex-col gap-1.5">
        {quizzes.map(q => (
          <li key={q.id}>
            <Link
              href={eventPath(q)}
              className="flex items-baseline justify-between gap-3 rounded-lg bg-ink px-3 py-2 hover:bg-bottle2 transition-colors"
            >
              <span className="text-[13px] text-chalk">{DAY_FULL[q.day]}</span>
              <span className="text-[11px] text-chalk-dim">{q.startTime}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
