// Detect the "quiz hidden in a booking widget" pattern: a recurring quiz that
// appears only as a bookable option inside an embedded booking system
// (DesignMyNight and friends), with no schedule in the visible text. This is a
// classifier blind spot - the strip sees the word "Quiz" in a booking menu but
// no described schedule, so it says no. We surface it as an explicit signal that
// hints the classifier and, failing that, routes the page to a human.

const BOOKING_PROVIDERS =
  /designmynight|collinsintegration|sevenrooms|resdiary|quandoo|opentable|liveres|yumpingo/i;

// Booking-widget UI vocabulary - what surrounds a bookable option in the widget.
const BOOKING_UI =
  /booking\s*type|select\s*(a\s*)?type|select\s*date|book\s*(a\s*)?table|reserve/i;

export function hasBookingWidget(html: string): boolean {
  return BOOKING_PROVIDERS.test(html);
}

/**
 * True when a booking widget lists "quiz" as a BOOKABLE OPTION - i.e. a real
 * quiz whose schedule is only inside the widget. The quiz mention must sit next
 * to booking-widget UI text, not in a marketing sentence ("...live music and
 * quiz nights to limited-edition menus..."), which was firing false positives.
 */
export function bookingQuizSignal(html: string, text: string): boolean {
  if (!hasBookingWidget(html)) return false;
  const re = /\bquiz\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const around = text.slice(Math.max(0, m.index - 70), m.index + 70);
    if (BOOKING_UI.test(around)) return true;
  }
  return false;
}
