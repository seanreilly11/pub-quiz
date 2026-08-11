import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi } from "vitest";
import DayChips from "../DayChips";

describe("DayChips", () => {
  it("renders Any plus all 7 days", () => {
    render(
      <DayChips
        days={[]}
        tonight={false}
        onDaysChange={() => {}}
        onTonightChange={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: /any/i })).toBeInTheDocument();
    ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].forEach((d) => {
      expect(screen.getByRole("button", { name: d })).toBeInTheDocument();
    });
  });

  it("marks every selected day active", () => {
    render(
      <DayChips
        days={["wed", "fri"]}
        tonight={false}
        onDaysChange={() => {}}
        onTonightChange={() => {}}
      />,
    );
    expect(screen.getByRole("button", { name: "Wed" }).className).toMatch(/bg-brass/);
    expect(screen.getByRole("button", { name: "Fri" }).className).toMatch(/bg-brass/);
    expect(screen.getByRole("button", { name: "Mon" }).className).not.toMatch(/bg-brass/);
  });

  it("adds a day to the selection when tapped", async () => {
    const onDaysChange = vi.fn();
    render(
      <DayChips
        days={["tue"]}
        tonight={false}
        onDaysChange={onDaysChange}
        onTonightChange={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Thu" }));
    expect(onDaysChange).toHaveBeenCalledWith(["tue", "thu"]);
  });

  it("removes a day when its active chip is tapped again", async () => {
    const onDaysChange = vi.fn();
    render(
      <DayChips
        days={["tue", "thu"]}
        tonight={false}
        onDaysChange={onDaysChange}
        onTonightChange={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Tue" }));
    expect(onDaysChange).toHaveBeenCalledWith(["thu"]);
  });

  it("clears the selection when Any is clicked", async () => {
    const onDaysChange = vi.fn();
    render(
      <DayChips
        days={["tue", "wed"]}
        tonight={false}
        onDaysChange={onDaysChange}
        onTonightChange={() => {}}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /^any$/i }));
    expect(onDaysChange).toHaveBeenCalledWith([]);
  });
});

describe("DayChips - Tonight exclusivity", () => {
  it("renders the Tonight chip first, before Any", () => {
    render(
      <DayChips
        days={[]}
        tonight={false}
        onDaysChange={() => {}}
        onTonightChange={() => {}}
      />,
    );
    const buttons = screen.getAllByRole("button");
    expect(buttons[0]).toHaveAccessibleName(/on tonight/i);
  });

  it("drops the day selection when Tonight is switched on", async () => {
    const onDaysChange = vi.fn();
    const onTonightChange = vi.fn();
    render(
      <DayChips
        days={["wed"]}
        tonight={false}
        onDaysChange={onDaysChange}
        onTonightChange={onTonightChange}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /on tonight/i }));
    expect(onTonightChange).toHaveBeenCalledWith(true);
    expect(onDaysChange).toHaveBeenCalledWith([]);
  });

  it("switches Tonight off when a day is picked", async () => {
    const onDaysChange = vi.fn();
    const onTonightChange = vi.fn();
    render(
      <DayChips
        days={[]}
        tonight={true}
        onDaysChange={onDaysChange}
        onTonightChange={onTonightChange}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Thu" }));
    expect(onDaysChange).toHaveBeenCalledWith(["thu"]);
    expect(onTonightChange).toHaveBeenCalledWith(false);
  });

  it("shows no day chip as active while Tonight is on", () => {
    render(
      <DayChips
        days={[]}
        tonight={true}
        onDaysChange={() => {}}
        onTonightChange={() => {}}
      />,
    );
    expect(
      screen.getByRole("button", { name: /^any$/i }).className,
    ).not.toMatch(/bg-brass/);
  });
});
