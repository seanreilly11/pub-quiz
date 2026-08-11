import { describe, it, expect } from "vitest";
import { extractPageVenue } from "../identity";

describe("extractPageVenue", () => {
  it("prefers og:site_name", () => {
    const html = `<meta property="og:site_name" content="The Moby Dick" /><title>Events | The Moby Dick</title>`;
    expect(extractPageVenue(html)).toBe("The Moby Dick");
  });

  it("falls back to og:title", () => {
    expect(
      extractPageVenue('<meta property="og:title" content="The Foxglove Free House" />'),
    ).toBe("The Foxglove Free House");
  });

  it("reads a schema.org local-business name", () => {
    const html = `<script type="application/ld+json">{"@type":"Restaurant","name":"Craft Beer Co Covent Garden"}</script>`;
    expect(extractPageVenue(html)).toBe("Craft Beer Co Covent Garden");
  });

  it("trims a <title> at the first separator", () => {
    expect(extractPageVenue("<title>The Regent | Whats On</title>")).toBe("The Regent");
  });

  it("falls back to <h1>", () => {
    expect(extractPageVenue("<h1>The Gatehouse</h1>")).toBe("The Gatehouse");
  });

  it("returns null when nothing identifies the page", () => {
    expect(extractPageVenue("<div>just some text</div>")).toBeNull();
  });
});
