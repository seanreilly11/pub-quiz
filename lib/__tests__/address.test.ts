import { describe, it, expect } from "vitest";
import { addressLine1, formatAddress } from "../address";
import { getEventBySlug, allVenues } from "../data";
import type { TriviaVenue } from "../types";

const base = {
  street: "Pitfield St",
  area: "Hoxton",
  city: "London",
} as TriviaVenue;

describe("addressLine1", () => {
  it("joins the house number to the street", () => {
    expect(addressLine1({ ...base, houseNumber: "42" })).toBe("42 Pitfield St");
  });

  it("falls back to the street alone when there is no number", () => {
    expect(addressLine1(base)).toBe("Pitfield St");
  });
});

describe("formatAddress", () => {
  it("renders number, street, area and postcode in postal order", () => {
    expect(
      formatAddress({ ...base, houseNumber: "42", postcode: "N1 6EY" }),
    ).toBe("42 Pitfield St, Hoxton, N1 6EY");
  });

  it("omits a missing postcode rather than leaving a dangling comma", () => {
    expect(formatAddress({ ...base, houseNumber: "42" })).toBe(
      "42 Pitfield St, Hoxton",
    );
  });

  it("omits a missing house number", () => {
    expect(formatAddress({ ...base, postcode: "N1 6EY" })).toBe(
      "Pitfield St, Hoxton, N1 6EY",
    );
  });
});

describe("mock data - addresses", () => {
  it("gives every venue a house number and a postcode", () => {
    // §7a: the full address always appears on detail and share links, so a
    // shared link is never ambiguous. That needs more than street + area.
    for (const v of allVenues()) {
      expect(v.houseNumber, `${v.slug} houseNumber`).toBeTruthy();
      expect(v.postcode, `${v.slug} postcode`).toBeTruthy();
    }
  });

  it("formats a real venue into a full postal address", () => {
    const v = getEventBySlug("london", "the-red-lion-hoxton", "thursday-quiz")!;
    expect(formatAddress(v)).toMatch(/^\d+ .+, Hoxton, [A-Z]{1,2}\d/);
  });

  it("gives the two Crowns in Hoxton different postcodes", () => {
    // Same name, same area, same-ish street names - the postcode is the last
    // thing that makes a shared link unambiguous.
    const crowns = allVenues().filter(
      (v) => v.name === "The Crown" && v.area === "Hoxton",
    );
    expect(crowns).toHaveLength(2);
    expect(new Set(crowns.map((v) => v.postcode)).size).toBe(2);
  });
});
