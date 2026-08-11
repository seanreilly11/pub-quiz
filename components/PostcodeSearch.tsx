"use client";

import { useState } from "react";
import { Search } from "lucide-react";

interface Props {
  /** Same handler Near Me uses: recentres the map and the distance origin. */
  onLocate: (lat: number, lng: number) => void;
}

/**
 * Type a UK postcode, hit enter, and the map flies there. Geocoded via
 * postcodes.io - free, no API key, no billing (unlike Google Geocoding).
 */
export default function PostcodeSearch({ onLocate }: Props) {
  const [value, setValue] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const pc = value.trim();
    if (!pc) return;
    setStatus("loading");
    try {
      const res = await fetch(
        `https://api.postcodes.io/postcodes/${encodeURIComponent(pc)}`,
      );
      if (!res.ok) throw new Error("not found");
      const { result } = await res.json();
      if (typeof result?.latitude !== "number") throw new Error("no coords");
      setStatus("idle");
      onLocate(result.latitude, result.longitude);
    } catch {
      setStatus("error");
    }
  }

  const inputCls = [
    "w-24 sm:w-32 bg-ink border rounded-md text-[12px] text-chalk placeholder:text-chalk-dim pl-7 pr-2 py-1.5 focus:outline-none transition-colors",
    status === "error" ? "border-red-500/70" : "border-line focus:border-brass",
    status === "loading" ? "opacity-60" : "",
  ].join(" ");

  return (
    <form onSubmit={onSubmit} role="search" className="relative shrink-0">
      <Search
        size={13}
        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-chalk-dim pointer-events-none"
      />
      <input
        type="text"
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          if (status !== "idle") setStatus("idle");
        }}
        placeholder="Postcode"
        aria-label="Search by postcode"
        aria-invalid={status === "error"}
        aria-busy={status === "loading"}
        className={inputCls}
      />
      {status === "error" && (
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
