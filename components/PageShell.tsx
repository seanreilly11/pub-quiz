import Link from "next/link";
import Header from "./Header";

interface Props {
  children: React.ReactNode;
}

/** Shared chrome for every standalone (non-overlay) page: header, a max-width
 *  column, and the "All quizzes" back link. Three copies of this - LegalPage,
 *  the venue chooser and the event listing page - were byte-identical before
 *  this extraction, which is exactly what CLAUDE.md's duplication rule exists
 *  to stop. */
export default function PageShell({ children }: Props) {
  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-6">
        <Link
          href="/"
          className="text-[12px] text-chalk-dim hover:text-chalk mb-4 inline-block transition-colors"
        >
          ← All quizzes
        </Link>
        {children}
      </main>
    </div>
  );
}
