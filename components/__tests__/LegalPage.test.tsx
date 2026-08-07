import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import LegalPage from "../LegalPage";

describe("LegalPage", () => {
  it("renders the title as the page heading", () => {
    render(
      <LegalPage title="Privacy" updated="2026-08-02">
        <p>Body</p>
      </LegalPage>,
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Privacy",
    );
  });

  it("says when it was last updated", () => {
    render(
      <LegalPage title="Privacy" updated="2026-08-02">
        <p>Body</p>
      </LegalPage>,
    );
    // With the year. A policy's date can be years old, so the year is the
    // whole point - this is why it does not reuse the trust badge's formatter
    // (formatBadgeDate, lib/trust.ts), which deliberately omits it.
    expect(screen.getByText(/Last updated 2 Aug 2026/)).toBeInTheDocument();
  });

  it("renders its children", () => {
    render(
      <LegalPage title="Terms" updated="2026-08-02">
        <p>Specific text</p>
      </LegalPage>,
    );
    expect(screen.getByText("Specific text")).toBeInTheDocument();
  });

  it("links back home", () => {
    render(
      <LegalPage title="Terms" updated="2026-08-02">
        <p>x</p>
      </LegalPage>,
    );
    expect(screen.getByRole("link", { name: /All quizzes/ })).toHaveAttribute(
      "href",
      "/",
    );
  });
});
