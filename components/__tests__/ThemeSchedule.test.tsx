import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import ThemeSchedule from "../ThemeSchedule";
import { parseISODate } from "@/lib/dates";

const themes = [
  { date: parseISODate("2026-08-14"), theme: "Film" },
  { date: parseISODate("2026-08-21"), theme: "Music" },
  { date: parseISODate("2026-08-28"), theme: "General" },
];

describe("ThemeSchedule", () => {
  it("lists each upcoming theme with its date", () => {
    render(<ThemeSchedule themes={themes} />);
    expect(screen.getByText(/14 Aug/)).toBeInTheDocument();
    expect(screen.getByText(/Film/)).toBeInTheDocument();
    expect(screen.getByText(/28 Aug/)).toBeInTheDocument();
  });

  it("renders nothing when there are no themes", () => {
    // §7: where none is known, show nothing - never "not confirmed".
    const { container } = render(<ThemeSchedule themes={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing for a single theme, which the strip already shows", () => {
    const { container } = render(<ThemeSchedule themes={[themes[0]!]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
