import { CheckCircle, Clock, Globe } from "lucide-react";
import type { VerificationSource } from "@/lib/types";
import type { ConfirmationAge } from "@/lib/trust";

interface Props {
  source: VerificationSource;
  date: string;
  age?: ConfirmationAge;
  /** Compact icon for list tiles / map - the full text pill would crowd the
   *  card. The status colour and icon carry the gist; the exact wording and
   *  date live on the detail view (and in the icon's title/aria-label). */
  compact?: boolean;
}

export default function TrustPill({
  source,
  date,
  age = "fresh",
  compact = false,
}: Props) {
  // A stale pub confirmation is demoted to roughly website-level trust: the
  // reply happened, but it is too old to still assert as current fact.
  const stale = age === "stale";
  const isConfirmed = source === "pub" && !stale;

  const label = stale
    ? `Last confirmed ${date} - checking again soon`
    : isConfirmed
      ? `Checked with pub · ${date}`
      : `From pub's site · ${date}`;

  if (compact) {
    const Icon = stale ? Clock : isConfirmed ? CheckCircle : Globe;
    return (
      <span
        role="img"
        aria-label={label}
        title={label}
        className={[
          "inline-flex items-center justify-center w-6 h-6 rounded-full border flex-shrink-0",
          isConfirmed
            ? "bg-confirmed/15 border-confirmed text-confirmed"
            : "bg-website/10 border-dashed border-website text-website",
          age === "ageing" ? "opacity-75" : "",
        ].join(" ")}
      >
        <Icon size={13} aria-hidden="true" />
      </span>
    );
  }

  return (
    <span
      className={[
        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-[0.3px] border whitespace-nowrap",
        isConfirmed
          ? "bg-confirmed/15 border-confirmed text-confirmed"
          : "bg-website/10 border-dashed border-website text-website",
        age === "ageing" ? "opacity-75" : "",
      ].join(" ")}
    >
      <span
        className={[
          "w-1.5 h-1.5 flex-shrink-0",
          isConfirmed ? "bg-confirmed rounded-full" : "bg-website rounded-sm",
        ].join(" ")}
        aria-hidden="true"
      />
      {label}
    </span>
  );
}
