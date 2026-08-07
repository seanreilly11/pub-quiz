import type { TriviaVenue } from "./types";

export interface QuizPartition {
  live: TriviaVenue[];
  ended: TriviaVenue[];
}

/**
 * Split a venue's quizzes into live and ended.
 *
 * §7a: an ended listing keeps its own page but is never offered as a choice.
 * `/quiz/[city]/[venue]` and `QuizChooser` both need this same split - the
 * redirect target, the chooser's list, and the "runs N quizzes" count in
 * `generateMetadata` must never disagree about which quizzes are live. A
 * single pure function is the one place that decision is made, so a pub
 * with a mix of live and ended quizzes can't drift out of sync between them.
 */
export function partitionQuizzes(quizzes: TriviaVenue[]): QuizPartition {
  return {
    live: quizzes.filter((q) => q.status === "live"),
    ended: quizzes.filter((q) => q.status !== "live"),
  };
}
