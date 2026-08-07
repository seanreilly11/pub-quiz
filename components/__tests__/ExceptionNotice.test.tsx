import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import ExceptionNotice from "../ExceptionNotice";

describe("ExceptionNotice - cancelled", () => {
  it("shows the note", () => {
    render(
      <ExceptionNotice
        occurrence={{
          date: "2026-12-22",
          kind: "cancelled",
          note: "Closed for Christmas - back 5 Jan",
        }}
      />,
    );
    expect(screen.getByText(/closed for christmas/i)).toBeInTheDocument();
  });

  it("falls back to generic copy when no note is given", () => {
    render(
      <ExceptionNotice
        occurrence={{ date: "2026-12-22", kind: "cancelled" }}
      />,
    );
    expect(screen.getByText(/not running/i)).toBeInTheDocument();
  });
});

describe("ExceptionNotice - moved", () => {
  it("shows the note for a moved quiz", () => {
    render(
      <ExceptionNotice
        occurrence={{
          date: "2026-08-04",
          kind: "moved",
          newDate: "2026-08-05",
          note: "Moved for the bank holiday",
        }}
      />,
    );
    expect(screen.getByText(/moved for the bank holiday/i)).toBeInTheDocument();
  });

  it("falls back to generic copy for a move with no note", () => {
    render(
      <ExceptionNotice
        occurrence={{
          date: "2026-08-04",
          kind: "moved",
          newDate: "2026-08-05",
        }}
      />,
    );
    expect(screen.getByText(/moved this week/i)).toBeInTheDocument();
  });
});

describe("ExceptionNotice - themed", () => {
  it("renders nothing - a theme is content, not a schedule change", () => {
    const { container } = render(
      <ExceptionNotice
        occurrence={{ date: "2026-07-21", kind: "themed", theme: "90s music" }}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe("ExceptionNotice - special", () => {
  it("shows the note", () => {
    render(
      <ExceptionNotice
        occurrence={{
          date: "2026-07-21",
          kind: "special",
          note: "Charity night",
        }}
      />,
    );
    expect(screen.getByText(/charity night/i)).toBeInTheDocument();
  });
});

describe("ExceptionNotice - accessibility", () => {
  it("does not rely on colour alone", () => {
    render(
      <ExceptionNotice
        occurrence={{ date: "2026-12-22", kind: "cancelled" }}
      />,
    );
    // an icon carrying a text alternative sits alongside the copy
    expect(
      screen.getByRole("img", { name: /schedule change/i }),
    ).toBeInTheDocument();
  });
});
