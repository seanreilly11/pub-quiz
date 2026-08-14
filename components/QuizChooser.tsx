import QuizLinkRow from './QuizLinkRow';
import { DAY_FULL } from '@/lib/days';
import { eventPath } from '@/lib/urls';
import { formatAddress } from '@/lib/address';
import { numberWord } from '@/lib/numberWord';
import type { TriviaVenue } from '@/lib/types';

interface Props {
  quizzes: TriviaVenue[];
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
    <section className="rounded-xl border border-line ground-panel p-5">
      <h1 className="font-display text-[15px] tracking-[1px] uppercase text-chalk mb-1">
        {pub.name} runs {numberWord(quizzes.length)} quizzes
      </h1>
      <p className="text-[12px] text-chalk-dim mb-5">{formatAddress(pub)}</p>

      <ul className="flex flex-col gap-1.5">
        {quizzes.map(q => (
          <li key={q.id}>
            <QuizLinkRow href={eventPath(q)} primary={DAY_FULL[q.day]} detail={q.startTime} />
          </li>
        ))}
      </ul>
    </section>
  );
}
