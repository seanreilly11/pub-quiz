import { describe, it, expect } from "vitest";
import { stripPage } from "../strip";

describe("stripPage", () => {
  it("keeps main content, drops nav/footer/script", () => {
    const html = `<html><body>
      <nav>Home About Contact</nav>
      <main><h1>Quiz Night</h1><p>Every Thursday from 8pm</p></main>
      <footer>&copy; 2026 The Pub</footer>
      <script>trackVisitor()</script>
    </body></html>`;
    const { text } = stripPage(html);
    expect(text).toContain("Quiz Night");
    expect(text).toContain("Every Thursday from 8pm");
    expect(text).not.toContain("Home About");
    expect(text).not.toContain("2026 The Pub");
    expect(text).not.toContain("trackVisitor");
  });

  it("drops <noscript> fallback chrome but keeps rendered content", () => {
    const html = `<body>
      <noscript>Please enable JavaScript</noscript>
      <main><p>Pub Quiz every Tuesday at 7:30</p></main>
    </body>`;
    const { text } = stripPage(html);
    expect(text).toContain("Pub Quiz every Tuesday");
    expect(text).not.toContain("enable JavaScript");
  });

  it("removes a cookie banner but keeps the events section", () => {
    const html = `<body>
      <div class="cookie-banner">We use cookies. Accept all?</div>
      <main><section id="events"><h2>Events</h2><p>Quiz on Wednesdays</p></section></main>
    </body>`;
    const { text } = stripPage(html);
    expect(text).toContain("Quiz on Wednesdays");
    expect(text).not.toContain("We use cookies");
  });

  it("falls back to <body> when there is no <main>", () => {
    const html = `<body>
      <nav>Menu Nav Links</nav>
      <p>Quiz every Friday night</p>
      <footer>Footer stuff</footer>
    </body>`;
    const { text } = stripPage(html);
    expect(text).toContain("Quiz every Friday night");
    expect(text).not.toContain("Menu Nav Links");
    expect(text).not.toContain("Footer stuff");
  });
});
