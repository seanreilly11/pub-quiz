import type { TriviaVenue } from './types';

type AddressParts = Pick<TriviaVenue, 'street' | 'area'> &
  Partial<Pick<TriviaVenue, 'houseNumber' | 'postcode'>>;

/**
 * The first postal line — maps to `venues.address_line1`.
 *
 * Composed rather than stored, so the short `street` shown on a card and the
 * full line shown on detail can never disagree.
 */
export function addressLine1(v: AddressParts): string {
  return v.houseNumber ? `${v.houseNumber} ${v.street}` : v.street;
}

/**
 * The full address for the detail page and share links.
 *
 * §7a requires this wherever a link can be shared, because street + area alone
 * does not separate two same-named pubs in the same area — and the postcode is
 * what someone actually pastes into a maps app.
 *
 * Missing parts drop out silently: an absent postcode is not the "unknown"
 * state §7a defines for facts like the entry fee, it is just an address we
 * hold less precisely.
 */
export function formatAddress(v: AddressParts): string {
  return [addressLine1(v), v.area, v.postcode].filter(Boolean).join(', ');
}
