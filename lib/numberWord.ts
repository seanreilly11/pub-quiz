const WORDS = ['no', 'one', 'two', 'three', 'four'];

/**
 * 'two' reads better than '2' in a sentence, but only while the number is
 * small enough to have a familiar word. Beyond that, digits.
 *
 * Shared by `QuizChooser` (the on-page heading) and the venue route's
 * `generateMetadata` (the "runs N pub quizzes a week" description) — both
 * describe the same count and must not drift apart in phrasing.
 */
export function numberWord(n: number): string {
  return WORDS[n] ?? String(n);
}
