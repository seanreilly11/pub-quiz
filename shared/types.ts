// Cross-boundary types shared between the web app and the extractor.
//
// The web app's existing `lib/types.ts` stays the source of truth - ~45 files
// already import from it and moving it is churn without value. This file
// re-exports the web-app-facing types so both sides can reach them through a
// single `@shared/*` alias. If workspaces are added later, `shared/` promotes
// cleanly to `packages/shared/` and this re-export barrel moves with it.
//
// Extractor-only types (candidates, format tags) live in `./extractor.ts`.
export type {
  DayKey,
  VerificationSource,
  FrequencyKey,
  Verification,
  EventOccurrence,
  TriviaVenue,
  FilterState,
} from "../lib/types";
