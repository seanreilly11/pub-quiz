import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import DayChips from "../DayChips";

describe("DayChips", () => {
  it("renders Any plus all 7 days", () => {
    render(
      <DayChips
        value="any"
        tonight={false}
        onChange={() => {}}
        onTonightChange={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: /any/i })).toBeInTheDocument();
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].forEach((d) => {
      expect(screen.getByRole("button", { name: d })).toBeInTheDocument();
    });
  });

  it("marks the active chip", () => {
    render(
      <DayChips
        value="wed"
        tonight={false}
        onChange={() => {}}
        onTonightChange={() => {}}
      />,
    );
    const active = screen.getByRole("button", { name: "Wed" });
    expect(active.className).toMatch(/bg-brass/);
  });

  it("calls onChange with the selected day", async () => {
    const onChange = vi.fn();
    render(
      <DayChips
        value="any"
        tonight={false}
        onChange={onChange}
        onTonightChange={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Tue" }));
    expect(onChange).toHaveBeenCalledWith("tue");
  });

  it('calls onChange with "any" when Any is clicked', async () => {
    const onChange = vi.fn();
    render(
      <DayChips
        value="tue"
        tonight={false}
        onChange={onChange}
        onTonightChange={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /any/i }));
    expect(onChange).toHaveBeenCalledWith("any");
  });
});

describe("DayChips - Tonight exclusivity", () => {
  it("renders the Tonight chip first, before Any", () => {
    render(
      <DayChips
        value="any"
        tonight={false}
        onChange={() => {}}
        onTonightChange={() => {}}
      />,
    );
    const buttons = screen.getAllByRole("button");
    expect(buttons[0]).toHaveAccessibleName(/on tonight/i);
  });

  it("drops the day selection when Tonight is switched on", async () => {
    const onChange = vi.fn();
    const onTonightChange = vi.fn();
    render(
      <DayChips
        value="wed"
        tonight={false}
        onChange={onChange}
        onTonightChange={onTonightChange}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /on tonight/i }));
    expect(onTonightChange).toHaveBeenCalledWith(true);
    expect(onChange).toHaveBeenCalledWith("any");
  });

  it("switches Tonight off when a day is picked", async () => {
    const onChange = vi.fn();
    const onTonightChange = vi.fn();
    render(
      <DayChips
        value="any"
        tonight={true}
        onChange={onChange}
        onTonightChange={onTonightChange}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Thu" }));
    expect(onChange).toHaveBeenCalledWith("thu");
    expect(onTonightChange).toHaveBeenCalledWith(false);
  });

  it("shows no day chip as active while Tonight is on", () => {
    render(
      <DayChips
        value="any"
        tonight={true}
        onChange={() => {}}
        onTonightChange={() => {}}
      />,
    );
    expect(
      screen.getByRole("button", { name: /^any$/i }).className,
    ).not.toMatch(/bg-brass/);
  });
});
