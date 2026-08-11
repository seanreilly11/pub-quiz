import Link from "next/link";
import Header from "./Header";

interface Props {
  children: React.ReactNode;
  /** Widen the column on desktop. The event listing page opts in because it
   *  lays its body out in two columns (record + action rail) and the narrow
   *  reading column would strand that rail in white space. Legal pages and the
   *  venue chooser stay narrow - they're single columns of prose. Only bites at
   *  lg; mobile is identical either way. */
  wide?: boolean;
}

/** Shared chrome for every standalone (non-overlay) page: header, a max-width
 *  column, and the "All quizzes" back link. Three copies of this - LegalPage,
 *  the venue chooser and the event listing page - were byte-identical before
 *  this extraction, which is exactly what CLAUDE.md's duplication rule exists
 *  to stop. */
export default function PageShell({ children, wide = false }: Props) {
  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main
        className={`flex-1 mx-auto w-full px-4 py-6 ${
          wide ? "max-w-xl lg:max-w-4xl" : "max-w-xl"
        }`}
      >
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
