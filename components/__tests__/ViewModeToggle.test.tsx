import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ViewModeToggle from "../ViewModeToggle";

describe("ViewModeToggle", () => {
  it("offers all three modes", () => {
    render(<ViewModeToggle value="split" onChange={() => {}} />);
    for (const label of ["Map", "List", "Split"]) {
      expect(screen.getByRole("radio", { name: label })).toBeInTheDocument();
    }
  });

  it("marks the current mode as selected", () => {
    render(<ViewModeToggle value="list" onChange={() => {}} />);
    expect(screen.getByRole("radio", { name: "List" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Map" })).not.toBeChecked();
  });

  it("reports a change", async () => {
    const onChange = vi.fn();
    render(<ViewModeToggle value="split" onChange={onChange} />);
    await userEvent.click(screen.getByRole("radio", { name: "Map" }));
    expect(onChange).toHaveBeenCalledWith("map");
  });
});

describe("ViewModeToggle - radio keyboard semantics", () => {
  // role="radiogroup"/"radio" promises real radio-button keyboard behaviour:
  // only the checked radio is in the tab order, and arrow keys move *and*
  // select. Without this, a screen reader announces "radio button, 1 of 3"
  // over controls where the implied keys are dead.
  it("puts only the selected radio in the tab order", () => {
    render(<ViewModeToggle value="list" onChange={() => {}} />);
    expect(screen.getByRole("radio", { name: "List" })).toHaveAttribute(
      "tabIndex",
      "0",
    );
    expect(screen.getByRole("radio", { name: "Map" })).toHaveAttribute(
      "tabIndex",
      "-1",
    );
    expect(screen.getByRole("radio", { name: "Split" })).toHaveAttribute(
      "tabIndex",
      "-1",
    );
  });

  it("moves and selects with ArrowRight, wrapping past the last option", async () => {
    const onChange = vi.fn();
    render(<ViewModeToggle value="split" onChange={onChange} />);
    screen.getByRole("radio", { name: "Split" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenCalledWith("map");
  });

  it("moves and selects with ArrowLeft, wrapping past the first option", async () => {
    const onChange = vi.fn();
    render(<ViewModeToggle value="map" onChange={onChange} />);
    screen.getByRole("radio", { name: "Map" }).focus();
    await userEvent.keyboard("{ArrowLeft}");
    expect(onChange).toHaveBeenCalledWith("split");
  });

  it("treats ArrowDown/ArrowUp the same as ArrowRight/ArrowLeft", async () => {
    const onChange = vi.fn();
    render(<ViewModeToggle value="map" onChange={onChange} />);
    screen.getByRole("radio", { name: "Map" }).focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(onChange).toHaveBeenCalledWith("list");
  });
});
