interface Props {
  label: string;
  value: string | null;
  accent?: boolean;
}

/**
 * The three states of an optional field, per build spec §7a.
 *
 * A known value and an explicit negative ("Free entry") are both answers and
 * render as such. Null means we do not know, and must say so - defaulting it
 * to the friendly-sounding option is the exact dishonesty this product exists
 * to eliminate.
 */
export default function FactValue({ label, value, accent }: Props) {
  if (value === null) {
    return (
      <p
        data-unknown="true"
        className="text-[13px] font-medium text-chalk-dim italic"
      >
        {label} not confirmed
      </p>
    );
  }

  return (
    <p
      className={[
        "text-[13px] font-medium",
        accent ? "text-brass" : "text-chalk",
      ].join(" ")}
    >
      {value}
    </p>
  );
}
