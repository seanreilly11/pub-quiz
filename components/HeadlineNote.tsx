interface Props {
  note: string | null;
}

/**
 * The card's one headline line.
 *
 * Always exactly one line, truncated with an ellipsis, so cards stay scannable
 * however much a given pub has going on (§6). Renders nothing when there is no
 * note — the line collapses rather than reserving empty space.
 */
export default function HeadlineNote({ note }: Props) {
  if (!note) return null;

  return (
    <p className="truncate text-[11px] text-chalk-dim/90 mt-1.5" title={note}>
      {note}
    </p>
  );
}
