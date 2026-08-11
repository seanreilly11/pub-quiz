import { describe, it, expect, vi, afterEach } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SearchBox from "../SearchBox";

afterEach(() => vi.restoreAllMocks());

// SearchBox is controlled; a tiny host manages the value like the app does.
function Host({ onLocate }: { onLocate: (lat: number, lng: number) => void }) {
  const [q, setQ] = useState("");
  return <SearchBox value={q} onChange={setQ} onLocate={onLocate} />;
}

describe("SearchBox", () => {
  it("treats a pub name as a live text filter, never geocodes it", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const onLocate = vi.fn();
    const user = userEvent.setup();

    render(<Host onLocate={onLocate} />);
    const input = screen.getByLabelText(/search pubs or postcode/i);
    await user.type(input, "The Fox{enter}");

    expect(input).toHaveValue("The Fox");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(onLocate).not.toHaveBeenCalled();
  });

  it("geocodes a postcode on enter, locates, and clears the box", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ result: { latitude: 51.46, longitude: -0.11 } }),
    });
    vi.stubGlobal("fetch", fetchMock);
    const onLocate = vi.fn();
    const user = userEvent.setup();

    render(<Host onLocate={onLocate} />);
    const input = screen.getByLabelText(/search pubs or postcode/i);
    await user.type(input, "SW9 8PR{enter}");

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("SW9%208PR"),
    );
    expect(onLocate).toHaveBeenCalledWith(51.46, -0.11);
    expect(input).toHaveValue("");
  });

  it("shows an error on an unknown postcode and does not locate", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    const onLocate = vi.fn();
    const user = userEvent.setup();

    render(<Host onLocate={onLocate} />);
    await user.type(
      screen.getByLabelText(/search pubs or postcode/i),
      "SW1A 1AA{enter}",
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(/not found/i);
    expect(onLocate).not.toHaveBeenCalled();
  });
});
