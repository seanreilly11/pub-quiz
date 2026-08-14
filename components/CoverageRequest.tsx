"use client";

import { useState } from "react";
import { MapPinOff } from "lucide-react";

/**
 * §6's third empty state: not "no matches", but "we don't cover here at
 * all" (see `coverageBounds()` in lib/data.ts, and HomeClient for how the
 * two are told apart). Turns a dead end into expansion demand data.
 *
 * Modelled on ReportIssueForm's shape - local `sent` state flips to a
 * thank-you panel, no backend call - but shown directly rather than gated
 * behind a "spot something wrong?" link, since this component only ever
 * renders when it IS the pane's content.
 *
 * §2/§11 forbid backend calls and browser storage in this phase. The email
 * field is deliberately uncontrolled: its value is never read, so there is
 * nothing here that could be "wired up" by accident. This demonstrates the
 * interaction only - it does not collect, store or send anything.
 */
export default function CoverageRequest() {
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <div className="flex items-center justify-center h-full text-center px-6">
        <p className="rounded-lg border border-confirmed/25 bg-confirmed/8 px-3 py-2.5 text-[12px] text-chalk">
          Thanks - we&apos;ll let you know if we add quizzes near here.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center h-full text-center px-6 gap-3">
      <MapPinOff size={20} className="text-chalk-dim" aria-hidden="true" />
      <p className="text-chalk text-sm font-medium">
        No quizzes here yet - where should we cover next?
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSent(true);
        }}
        className="flex flex-col gap-2 w-full max-w-[220px]"
      >
        <label className="sr-only" htmlFor="coverage-email">
          Email
        </label>
        <input
          id="coverage-email"
          type="email"
          placeholder="you@example.com (optional)"
          className="w-full rounded-md border border-line surface-raised px-2 py-1.5 text-[12px] text-chalk outline-none focus-visible:border-brass"
        />
        <button
          type="submit"
          className="rounded-md bg-brass px-3 py-1.5 text-[12px] font-semibold text-ink hover:bg-brass-soft transition-colors"
        >
          Let me know
        </button>
      </form>
    </div>
  );
}
