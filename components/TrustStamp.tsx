import { CheckCircle, Clock } from "lucide-react";
import type { Verification } from "@/lib/types";
import { formatBadgeDate } from "@/lib/trust";
import type { ConfirmationAge } from "@/lib/trust";

interface Props {
  verification: Verification;
  age?: ConfirmationAge;
}

export default function TrustStamp({ verification, age = "fresh" }: Props) {
  // A stale pub confirmation is demoted to roughly website-level trust: the
  // reply happened, but it is too old to still assert as current fact.
  const stale = age === "stale";
  const wasConfirmedByPub = verification.source === "pub";
  const isConfirmed = wasConfirmedByPub && !stale;

  const heading =
    stale && wasConfirmedByPub
      ? "Checking again soon"
      : isConfirmed
        ? "Checked with the pub"
        : "From their website";

  const detail =
    stale && wasConfirmedByPub
      ? `Last confirmed ${formatBadgeDate(verification.confirmedDate)} - checking again soon`
      : isConfirmed
        ? `Confirmed by reply · ${formatBadgeDate(verification.confirmedDate)}`
        : `Awaiting pub reply · since ${formatBadgeDate(verification.foundDate)}`;

  return (
    <div
      className={[
        "flex items-center gap-3.5 rounded-xl p-3.5 border",
        isConfirmed
          ? "bg-confirmed/8 border-confirmed/25"
          : "bg-website/8 border-dashed border-website/40",
        age === "ageing" ? "opacity-75" : "",
      ].join(" ")}
    >
      <div
        className={[
          "w-[52px] h-[52px] rounded-full flex items-center justify-center flex-shrink-0 -rotate-6",
          isConfirmed
            ? "bg-confirmed"
            : "bg-transparent border-2 border-dashed border-website",
        ].join(" ")}
        aria-hidden="true"
      >
        {isConfirmed ? (
          <CheckCircle size={22} className="text-ink" />
        ) : (
          <Clock size={22} className="text-website" />
        )}
      </div>

      <div>
        <h4
          className={[
            "font-display text-[11px] tracking-[1.5px] uppercase font-semibold",
            isConfirmed ? "text-confirmed" : "text-website",
          ].join(" ")}
        >
          {heading}
        </h4>
        <p className="text-[12px] text-chalk-dim mt-0.5">{detail}</p>
      </div>
    </div>
  );
}
