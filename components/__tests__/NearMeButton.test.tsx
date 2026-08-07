import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, afterEach } from "vitest";
import NearMeButton from "../NearMeButton";

type SuccessCb = (position: {
  coords: { latitude: number; longitude: number };
}) => void;
type ErrorCb = (error: { code: number; message: string }) => void;

function stubGeolocation(
  getCurrentPosition:
    | ((success: SuccessCb, error?: ErrorCb) => void)
    | undefined,
) {
  Object.defineProperty(navigator, "geolocation", {
    value: getCurrentPosition ? { getCurrentPosition } : undefined,
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  // jsdom does not define navigator.geolocation by default - restore that
  // absence rather than leaving a stub behind for the next test.
  delete (navigator as unknown as { geolocation?: unknown }).geolocation;
});

describe("NearMeButton - never fires on mount", () => {
  it("does not call getCurrentPosition just from rendering", () => {
    const getCurrentPosition = vi.fn();
    stubGeolocation(getCurrentPosition);
    render(<NearMeButton onLocate={() => {}} />);
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });
});

describe("NearMeButton - success", () => {
  it("calls onLocate with the resolved coordinates on click", async () => {
    stubGeolocation((success) => {
      success({ coords: { latitude: 51.55, longitude: -0.05 } });
    });
    const onLocate = vi.fn();
    render(<NearMeButton onLocate={onLocate} />);
    await userEvent.click(screen.getByRole("button", { name: /near me/i }));
    expect(onLocate).toHaveBeenCalledWith(51.55, -0.05);
  });
});

describe("NearMeButton - denial", () => {
  it("does not call onLocate and explains why, rather than doing nothing silently", async () => {
    stubGeolocation((_success, error) => {
      error?.({ code: 1, message: "User denied Geolocation" }); // 1 === PERMISSION_DENIED
    });
    const onLocate = vi.fn();
    render(<NearMeButton onLocate={onLocate} />);
    await userEvent.click(screen.getByRole("button", { name: /near me/i }));

    expect(onLocate).not.toHaveBeenCalled();
    expect(screen.getByText(/location access was denied/i)).toBeInTheDocument();
  });

  it("explains an unavailable/timed-out position differently from a denial", async () => {
    stubGeolocation((_success, error) => {
      error?.({ code: 2, message: "Position unavailable" }); // POSITION_UNAVAILABLE
    });
    const onLocate = vi.fn();
    render(<NearMeButton onLocate={onLocate} />);
    await userEvent.click(screen.getByRole("button", { name: /near me/i }));

    expect(onLocate).not.toHaveBeenCalled();
    expect(
      screen.queryByText(/location access was denied/i),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/couldn.t get your location/i)).toBeInTheDocument();
  });
});

describe("NearMeButton - no Geolocation API", () => {
  it("hides the control rather than throwing", () => {
    stubGeolocation(undefined);
    expect(() => render(<NearMeButton onLocate={() => {}} />)).not.toThrow();
    expect(
      screen.queryByRole("button", { name: /near me/i }),
    ).not.toBeInTheDocument();
  });
});
