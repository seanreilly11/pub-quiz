import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PostcodeSearch from "../PostcodeSearch";

afterEach(() => vi.restoreAllMocks());

describe("PostcodeSearch", () => {
  it("geocodes a postcode and calls onLocate with its coords", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ result: { latitude: 51.46, longitude: -0.11 } }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const onLocate = vi.fn();
    const user = userEvent.setup();

    render(<PostcodeSearch onLocate={onLocate} />);
    await user.type(screen.getByLabelText(/postcode/i), "SW9 8PR{enter}");

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("SW9%208PR"),
    );
    expect(onLocate).toHaveBeenCalledWith(51.46, -0.11);
  });

  it("shows an error and does not locate on a bad postcode", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    const onLocate = vi.fn();
    const user = userEvent.setup();

    render(<PostcodeSearch onLocate={onLocate} />);
    await user.type(screen.getByLabelText(/postcode/i), "ZZ1{enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent(/not found/i);
    expect(onLocate).not.toHaveBeenCalled();
  });
});
