import { describe, it, expect } from "vitest";
import { parseRobots, isAllowed } from "../robots";

const UA = "Round Two Bot/0.1 (+https://roundtwo.example/bot)";

describe("robots.txt parsing and matching", () => {
  it("disallows a prefixed path and allows others", () => {
    const r = parseRobots("User-agent: *\nDisallow: /private", UA);
    expect(isAllowed(r, "/private/page")).toBe(false);
    expect(isAllowed(r, "/public/page")).toBe(true);
  });

  it("lets a more specific Allow override a broad Disallow", () => {
    const r = parseRobots("User-agent: *\nDisallow: /\nAllow: /public", UA);
    expect(isAllowed(r, "/public/x")).toBe(true);
    expect(isAllowed(r, "/secret")).toBe(false);
  });

  it("supports * wildcard and $ end-anchor", () => {
    const r = parseRobots("User-agent: *\nDisallow: /*.pdf$", UA);
    expect(isAllowed(r, "/docs/menu.pdf")).toBe(false);
    expect(isAllowed(r, "/docs/menu.html")).toBe(true);
  });

  it("prefers a specific user-agent group over *", () => {
    const content = [
      "User-agent: round two bot",
      "Disallow: /no-bots",
      "",
      "User-agent: *",
      "Disallow: /",
    ].join("\n");
    const r = parseRobots(content, UA);
    expect(isAllowed(r, "/no-bots")).toBe(false);
    expect(isAllowed(r, "/anything-else")).toBe(true); // '*' Disallow: / ignored
  });

  it("treats an empty Disallow as allow-all", () => {
    const r = parseRobots("User-agent: *\nDisallow:", UA);
    expect(isAllowed(r, "/anything")).toBe(true);
  });

  it("is lenient on malformed / empty content", () => {
    expect(isAllowed(parseRobots("", UA), "/x")).toBe(true);
    expect(
      isAllowed(parseRobots("garbage with no colon\nDisallow /nope", UA), "/nope"),
    ).toBe(true);
  });
});
