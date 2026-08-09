// Detect the "quiz hidden in a booking widget" pattern: a recurring quiz that
// appears only as a bookable option inside an embedded booking system
// (DesignMyNight and friends), with no schedule in the visible text. This is a
// classifier blind spot - the strip sees the word "Quiz" in a booking menu but
// no described schedule, so it says no. We surface it as an explicit signal that
// hints the classifier and, failing that, routes the page to a human.

const BOOKING_PROVIDERS =
  /designmynight|collinsintegration|sevenrooms|resdiary|quandoo|opentable|liveres|yumpingo/i;

export function hasBookingWidget(html: string): boolean {
  return BOOKING_PROVIDERS.test(html);
}

/**
 * True when the page embeds a booking widget AND mentions a quiz - i.e. a
 * bookable quiz whose schedule is likely only inside the widget. Deliberately
 * lenient: a false trigger costs one human review, a miss loses a real listing.
 */
export function bookingQuizSignal(html: string, text: string): boolean {
  return hasBookingWidget(html) && /\bquiz\b/i.test(text);
}
