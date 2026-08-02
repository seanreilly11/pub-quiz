import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';

export const metadata: Metadata = {
  title: 'Cookies | Round Two',
  description: 'What Round Two stores in your browser.',
  alternates: { canonical: '/cookies' },
};

export default function Cookies() {
  return (
    <LegalPage title="Cookies" updated="2026-08-02">
      <p>
        This page is a placeholder while the service is in development and will be
        replaced with a full cookie notice, and a consent banner, before any
        non-essential storage is used.
      </p>
      <p>
        <strong className="text-chalk">Today:</strong> Round Two sets no cookies of
        its own and runs no analytics.
      </p>
      <p>
        <strong className="text-chalk">Mapbox:</strong> the map library stores data
        in your browser to cache map tiles and remember its own state.
      </p>
    </LegalPage>
  );
}
