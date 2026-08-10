import { describe, it, expect } from "vitest";
import { bookingQuizSignal, hasBookingWidget } from "../signals";

describe("hasBookingWidget", () => {
  it("detects known providers", () => {
    expect(hasBookingWidget('<iframe src="https://book.designmynight.com/x">')).toBe(true);
    expect(hasBookingWidget("<div>powered by SevenRooms</div>")).toBe(true);
    expect(hasBookingWidget("<div>just a normal page</div>")).toBe(false);
  });
});

describe("bookingQuizSignal", () => {
  it("fires on a booking widget + quiz mention (the recall-miss pattern)", () => {
    const html = '<iframe src="https://book.designmynight.com/venue"></iframe>';
    expect(bookingQuizSignal(html, "Book a table: Dining, Drinks, Pub Quiz")).toBe(true);
  });

  it("does not fire without a booking widget (plain-text quiz is the classifier's job)", () => {
    expect(
      bookingQuizSignal("<div>Pub Quiz every Tuesday 8pm</div>", "Pub Quiz every Tuesday 8pm"),
    ).toBe(false);
  });

  it("does not fire when quiz is marketing prose, not a bookable option", () => {
    // The false-positive pattern: a booking widget on the page, but "quiz" only
    // appears in a marketing sentence far from any booking-widget UI.
    const html = '<iframe src="https://book.designmynight.com/venue"></iframe>';
    const text =
      "There's always something on - from live music and quiz nights to limited-edition menus and seasonal specials.";
    expect(bookingQuizSignal(html, text)).toBe(false);
  });

  it("does not fire on a booking widget with no quiz", () => {
    const html = '<script src="designmynight.js"></script>';
    expect(bookingQuizSignal(html, "Book a table: Sunday Roast, Drinks")).toBe(false);
  });
});
