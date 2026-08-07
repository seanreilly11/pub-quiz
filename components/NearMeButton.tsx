"use client";

import { useState } from "react";
import { LocateFixed } from "lucide-react";
import { useMounted } from "@/lib/useMounted";

interface Props {
  /** Fires once geolocation actually resolves. HomeClient uses this to pan
   *  the map *and* set the distance origin to the same point - see its own
   *  comment on why those travel together. */
  onLocate: (lat: number, lng: number) => void;
}

type Status = "idle" | "locating" | "denied" | "unavailable";

// Standard GeolocationPositionError codes (not always present as named
// constants on a stubbed error in tests, so compared as plain numbers).
const PERMISSION_DENIED = 1;

/**
 * §6: "Geo drops the user at their actual location rather than snapping to
 * a city centre." Fires only on this explicit click - **never** on mount -
 * so the page never throws an unprompted permission dialog at first paint,
 * and works unchanged for anyone who denies it or has no Geolocation API at
 * all.
 *
 * A denial is the case that actually matters: the map must stay exactly
 * where it was (this component never touches the viewport itself - it only
 * ever reports a resolved position upward via `onLocate`) and say why,
 * rather than the button silently doing nothing.
 *
 * §11 forbids browser storage, so neither a grant nor a denial is
 * remembered between loads - asking again next time is expected, not a bug
 * to "fix" with localStorage.
 */
export default function NearMeButton({ onLocate }: Props) {
  const mounted = useMounted();
  const [status, setStatus] = useState<Status>("idle");

  // Hidden before mount (the server has no `navigator` to check, so this
  // avoids a server/client markup mismatch) and whenever the browser has no
  // Geolocation API - an older browser, or a non-secure context - rather
  // than rendering a button that would throw when pressed.
  if (!mounted || typeof navigator === "undefined" || !navigator.geolocation) {
    return null;
  }

  function handleClick() {
    setStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setStatus("idle");
        onLocate(position.coords.latitude, position.coords.longitude);
      },
      (error) => {
        setStatus(error.code === PERMISSION_DENIED ? "denied" : "unavailable");
      },
    );
  }

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={handleClick}
        disabled={status === "locating"}
        className="flex items-center gap-1.5 text-[12px] text-chalk-dim hover:text-brass transition-colors disabled:opacity-50"
      >
        <LocateFixed size={14} aria-hidden="true" />
        {status === "locating" ? "Locating…" : "Near me"}
      </button>
      {status === "denied" && (
        <p className="text-[11px] text-chalk-dim">
          Location access was denied - turn it on in your browser settings to
          use this.
        </p>
      )}
      {status === "unavailable" && (
        <p className="text-[11px] text-chalk-dim">
          Couldn&apos;t get your location - try again.
        </p>
      )}
    </div>
  );
}
