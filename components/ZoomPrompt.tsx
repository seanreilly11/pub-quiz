import { ZoomIn } from "lucide-react";

/**
 * §6's minimum-zoom guard. Below `MIN_QUERY_ZOOM` the bbox would ask for
 * every venue on Earth, so HomeClient skips the query entirely rather than
 * running it and discarding the result - this is what fills the space where
 * a venue list or map pins would otherwise be.
 */
export default function ZoomPrompt() {
  return (
    <div className="flex flex-col items-center justify-center h-full text-center px-6 py-10 gap-2">
      <ZoomIn size={20} className="text-chalk-dim" aria-hidden="true" />
      <p className="text-chalk text-sm font-medium">Zoom in to see quizzes</p>
      <p className="text-chalk-dim text-[12px] leading-relaxed max-w-[220px]">
        This area is too wide to search - zoom in on a neighbourhood to load
        nearby quizzes.
      </p>
    </div>
  );
}
