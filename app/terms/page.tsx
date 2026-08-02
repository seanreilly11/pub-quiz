import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';

export const metadata: Metadata = {
  title: 'Terms | Round Two',
  description: 'Terms of use for Round Two.',
  alternates: { canonical: '/terms' },
};

export default function Terms() {
  return (
    <LegalPage title="Terms" updated="2026-08-02">
      <p>
        This page is a placeholder while the service is in development and will be
        replaced with full terms of use.
      </p>
      <p>
        <strong className="text-chalk">Accuracy:</strong> we check listings with the
        pub and show you when each one was last confirmed, but quizzes get cancelled
        and details change. Check with the pub before travelling.
      </p>
      <p>
        <strong className="text-chalk">Corrections:</strong> if a listing is wrong,
        use the report link on the listing page.
      </p>
    </LegalPage>
  );
}
