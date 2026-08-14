"use client";

import { useState } from "react";
import { Flag } from "lucide-react";

const REASONS = [
  { value: "not_running", label: "It's not running" },
  { value: "details_wrong", label: "Details are wrong" },
  { value: "venue_closed", label: "Venue closed" },
  { value: "other", label: "Other" },
] as const;

interface Props {
  venueName: string;
}

/**
 * §7 section 9 - the crowd accuracy signal that fills the gap between
 * quarterly email sweeps.
 *
 * Phase 1 is UI only: §2 forbids backend calls and browser storage, so submit
 * flips local state to the thank-you panel. Nothing here needs tearing out
 * when this later posts a `user_report` to the review queue.
 */
export default function ReportIssueForm({ venueName }: Props) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <p className="mt-5 rounded-lg border border-confirmed/25 bg-confirmed/8 px-3 py-2.5 text-[12px] text-chalk">
        Thanks - we&apos;ll check this with {venueName}.
      </p>
    );
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="mt-5 flex items-center gap-1.5 text-[12px] text-chalk-dim hover:text-brass transition-colors"
      >
        <Flag size={12} aria-hidden="true" />
        Spot something wrong?
      </button>
    );
  }

  return (
    <div className="mt-5 rounded-lg border border-line surface-raised p-3.5">
      <fieldset>
        <legend className="font-display text-[10px] tracking-[1.5px] uppercase text-chalk-dim mb-2">
          What&apos;s wrong?
        </legend>
        <div role="radiogroup" className="flex flex-col gap-1.5 mb-3">
          {REASONS.map((r) => (
            <label
              key={r.value}
              className="flex items-center gap-2 text-[12px] text-chalk cursor-pointer"
            >
              <input
                type="radio"
                name="reason"
                value={r.value}
                checked={reason === r.value}
                onChange={() => setReason(r.value)}
                className="accent-brass"
              />
              {r.label}
            </label>
          ))}
        </div>
      </fieldset>

      <label
        className="block text-[11px] text-chalk-dim mb-1"
        htmlFor="report-comment"
      >
        Anything else? (optional)
      </label>
      <textarea
        id="report-comment"
        rows={2}
        className="w-full rounded-md border border-line surface-pressable px-2 py-1.5 text-[12px] text-chalk outline-none focus-visible:border-brass"
      />

      <button
        onClick={() => reason && setSent(true)}
        className="mt-2.5 rounded-md bg-brass px-3 py-1.5 text-[12px] font-semibold text-ink hover:bg-brass-soft transition-colors disabled:opacity-40"
        disabled={!reason}
      >
        Send
      </button>
    </div>
  );
}
