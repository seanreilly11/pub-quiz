import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';

export const metadata: Metadata = {
  title: 'Privacy | Round Two',
  description: 'How Round Two handles personal data.',
  alternates: { canonical: '/privacy' },
};

export default function Privacy() {
  return (
    <LegalPage title="Privacy" updated="2026-08-02">
      <p>
        Round Two lists pub quiz nights in London. This page is a placeholder while
        the service is in development and will be replaced with a full UK GDPR
        privacy notice before any personal data is collected.
      </p>
      <p>
        <strong className="text-chalk">What we collect today:</strong> nothing that
        identifies you. The site holds no accounts and sets no analytics cookies.
      </p>
      <p>
        <strong className="text-chalk">Pub contact details:</strong> we email pubs to
        confirm their quiz details, using business contact information published by
        the pub. Any pub can ask to be removed from the directory.
      </p>
      <p>
        <strong className="text-chalk">Maps:</strong> the map is served by Mapbox,
        which receives your IP address in order to deliver map tiles.
      </p>
    </LegalPage>
  );
}
