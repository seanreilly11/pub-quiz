import { CalendarX } from 'lucide-react';
import type { EventException } from '@/lib/types';

interface Props {
  exception: EventException;
}

const FALLBACK: Record<EventException['kind'], string> = {
  cancelled: 'Not running on its usual date.',
  moved: 'Moved this week — check the date above.',
};

export default function ExceptionNotice({ exception }: Props) {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-dashed border-website/40 bg-website/8 px-3 py-2.5">
      <CalendarX
        size={15}
        className="text-website flex-shrink-0 mt-px"
        role="img"
        aria-label="Schedule change"
      />
      <p className="text-[12px] text-chalk leading-relaxed">
        {exception.note ?? FALLBACK[exception.kind]}
      </p>
    </div>
  );
}
