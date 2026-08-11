import { describe, it, expect } from "vitest";
import { nearestStation } from "../tubeStations";

describe("nearestStation", () => {
  it("returns the station a point sits on", () => {
    // Clapham Common's own coordinates.
    const s = nearestStation(51.4618, -0.1384);
    expect(s?.name).toBe("Clapham Common");
    expect(s?.miles).toBeLessThan(0.05);
  });

  it("finds the nearest, not just any, station", () => {
    // A point a few hundred metres north-east of Old Street.
    const s = nearestStation(51.5271, -0.0863);
    expect(s?.name).toBe("Old Street");
    expect(s?.miles).toBeLessThan(0.3);
  });

  it("strips the line-disambiguator suffix from duplicated stations", () => {
    // On top of Edgware Road (Circle) - the raw dataset name is "(C)".
    const s = nearestStation(51.5203, -0.17);
    expect(s?.name).toBe("Edgware Road");
  });

  it("returns null when nothing is within the guard distance", () => {
    // Manchester - far outside the London dataset.
    expect(nearestStation(53.4808, -2.2426)).toBeNull();
  });

  it("respects a custom maxMiles guard", () => {
    // Central London, but off any station and an impossibly tight radius.
    expect(nearestStation(51.508, -0.1281, 0.001)).toBeNull();
  });
});
