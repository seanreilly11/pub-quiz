"use client";

import { useState } from "react";
import { Search } from "lucide-react";

interface Props {
  value: string;
  onChange: (q: string) => void;
  /** Recentre the map on a postcode (same handler Near Me uses). */
  onLocate: (lat: number, lng: number) => void;
}

// A full UK postcode: "SW9 8PR", "EC1A 1BB", "M1 1AE" (space optional).
const UK_POSTCODE = /^[a-z]{1,2}\d[a-z\d]?\s*\d[a-z]{2}$/i;

/**
 * One search box for both jobs: typing filters the list by pub/area (live),
 * and entering a UK postcode flies the map there instead. Postcodes are
 * geocoded via postcodes.io (free, no key).
 */
export default function SearchBox({ value, onChange, onLocate }: Props) {
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const v = value.trim();
    if (!UK_POSTCODE.test(v)) return; // plain text - already filtering live
    setLoading(true);
    setError(false);
    try {
      const res = await fetch(
        `https://api.postcodes.io/postcodes/${encodeURIComponent(v)}`,
      );
      if (!res.ok) throw new Error();
      const { result } = await res.json();
      if (typeof result?.latitude !== "number") throw new Error();
      onChange(""); // clear so the list isn't filtered by the postcode string
      onLocate(result.latitude, result.longitude);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} role="search" className="relative w-full">
      <div
        className={[
          "flex items-center gap-2 surface-raised border rounded-lg px-3 py-1.5 min-w-[200px] transition-colors",
          error ? "border-red-500/70" : "border-line focus-within:border-brass",
        ].join(" ")}
      >
        <Search size={13} className="text-chalk-dim flex-shrink-0" />
        <input
          type="text"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            if (error) setError(false);
          }}
          placeholder="Pub, area, or postcode…"
          aria-label="Search pubs or postcode"
          aria-busy={loading}
          className="bg-transparent border-none outline-none text-chalk text-[13px] font-body placeholder:text-chalk-dim w-full"
        />
      </div>
      {error && (
        <span
          role="alert"
          className="absolute top-full left-0 mt-1 text-[11px] text-red-400 whitespace-nowrap"
        >
          Postcode not found
        </span>
      )}
    </form>
  );
}
