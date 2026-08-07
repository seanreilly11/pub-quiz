import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect } from "vitest";
import CoverageRequest from "../CoverageRequest";

describe("CoverageRequest", () => {
  it('shows the "no quizzes here yet" message and an email field, with no extra click to reveal it', () => {
    // Unlike ReportIssueForm's collapsed-behind-a-link shape, this IS the
    // pane's content when it renders - nothing to click to reveal it.
    render(<CoverageRequest />);
    expect(screen.getByText(/no quizzes here yet/i)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /email/i })).toBeInTheDocument();
  });

  it("shows the thank-you state after submitting, and removes the form", async () => {
    render(<CoverageRequest />);
    await userEvent.type(
      screen.getByRole("textbox", { name: /email/i }),
      "me@example.com",
    );
    await userEvent.click(screen.getByRole("button", { name: /let me know/i }));
    expect(screen.getByText(/thanks/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: /email/i }),
    ).not.toBeInTheDocument();
  });

  it("submits without requiring an email - this captures interest, it does not gate on it", async () => {
    render(<CoverageRequest />);
    await userEvent.click(screen.getByRole("button", { name: /let me know/i }));
    expect(screen.getByText(/thanks/i)).toBeInTheDocument();
  });
});
