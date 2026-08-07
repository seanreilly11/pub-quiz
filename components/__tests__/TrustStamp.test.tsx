import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import TrustStamp from "../TrustStamp";
import type { Verification } from "@/lib/types";

const confirmedVerification: Verification = {
  source: "pub",
  foundDate: "2026-04-02",
  emailDate: "2026-04-05",
  confirmedDate: "2026-06-12",
};

const websiteVerification: Verification = {
  source: "website",
  foundDate: "2026-04-02",
  emailDate: "2026-04-05",
  confirmedDate: null,
};

describe("TrustStamp", () => {
  it("shows confirmed heading and date", () => {
    render(<TrustStamp verification={confirmedVerification} />);
    expect(screen.getByText(/checked with the pub/i)).toBeInTheDocument();
    expect(screen.getByText(/12 Jun/)).toBeInTheDocument();
    expect(screen.getByText(/confirmed by reply/i)).toBeInTheDocument();
  });

  it("shows website heading for source=website", () => {
    render(<TrustStamp verification={websiteVerification} />);
    expect(screen.getByText(/from their website/i)).toBeInTheDocument();
    expect(screen.getByText(/awaiting pub reply/i)).toBeInTheDocument();
  });
});

describe("TrustStamp - staleness", () => {
  it("demotes a stale pub confirmation to the dashed, website-level treatment", () => {
    const { container } = render(
      <TrustStamp verification={confirmedVerification} age="stale" />,
    );
    expect(screen.getByText(/last confirmed/i)).toBeInTheDocument();
    const el = container.firstChild as HTMLElement;
    expect(el.className).not.toMatch(/border-confirmed/);
    expect(el.className).toMatch(/border-dashed/);
  });

  it("keeps the full seal when fresh", () => {
    const { container } = render(
      <TrustStamp verification={confirmedVerification} age="fresh" />,
    );
    expect(screen.getByText(/checked with the pub/i)).toBeInTheDocument();
    const el = container.firstChild as HTMLElement;
    expect(el.className).toMatch(/border-confirmed/);
  });

  it("mutes an ageing confirmation but keeps the wording", () => {
    const { container } = render(
      <TrustStamp verification={confirmedVerification} age="ageing" />,
    );
    expect(screen.getByText(/checked with the pub/i)).toBeInTheDocument();
    const el = container.firstChild as HTMLElement;
    expect(el.className).toMatch(/opacity-75/);
  });
});
