'use client';

interface Props {
  active: boolean;
  onChange: (active: boolean) => void;
}

export default function TonightChip({ active, onChange }: Props) {
  return (
    <button
      onClick={() => onChange(!active)}
      aria-pressed={active}
      className={[
        'px-2.5 py-1 rounded-full border text-xs transition-colors cursor-pointer whitespace-nowrap',
        active
          ? 'bg-brass border-brass text-ink font-semibold'
          : 'border-line text-chalk-dim hover:border-brass hover:text-brass',
      ].join(' ')}
    >
      On tonight
    </button>
  );
}
