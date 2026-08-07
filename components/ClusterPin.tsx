'use client';

interface Props {
  count: number;
  onClick: () => void;
}

export default function ClusterPin({ count, onClick }: Props) {
  // A cluster is a mix of confirmed and website-sourced venues — colouring it
  // `confirmed` or `website` would claim a trust status for the group that we
  // don't actually know, the exact §7a failure this product exists to avoid.
  // Neutral bottle2/brass/chalk only; VenuePin owns the confirmed/website palette.
  const size =
    count >= 25
      ? 'w-12 h-12 text-sm'
      : count >= 10
        ? 'w-10 h-10 text-[13px]'
        : 'w-8 h-8 text-[11px]';

  return (
    <button
      onClick={onClick}
      aria-label={`${count} quizzes — zoom in`}
      className={[
        // §5 asks for a visible brass focus-visible outline. The bubble sits on
        // an arbitrary map background, so the offset ring is what keeps it
        // legible over light and dark tiles alike.
        'rounded-full bg-bottle2 border-2 border-brass text-chalk font-display font-semibold cursor-pointer transition-transform shadow-[0_2px_8px_rgba(0,0,0,0.5)] motion-safe:hover:scale-110 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-ink',
        size,
      ].join(' ')}
    >
      {count}
    </button>
  );
}
