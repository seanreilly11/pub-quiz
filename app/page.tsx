import { Suspense } from "react";
import type { Metadata } from "next";
import Header from "@/components/Header";
import HomeClient from "@/components/HomeClient";
import { parseViewMode, type ViewMode } from "@/lib/viewMode";
import { parseFilters, type SearchParams } from "@/lib/filters";
import { parseViewport } from "@/lib/viewport";

export const metadata: Metadata = {
  // Filters are query parameters and the detail overlay does not change the
  // URL, so every permutation of `/` is the same document. §4 requires the
  // overlay never to become a second indexable copy of a listing.
  alternates: { canonical: "/" },
};

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const initialFilters = parseFilters(params);
  const initialView: ViewMode = parseViewMode(params.view);
  const initialViewport = parseViewport(params);

  // This route is dynamic, so server time is current. Handing it to the client
  // lets `?tonight=1` be filtered correctly in the server HTML - a shared link
  // must not load showing every venue and then snap to the filtered set - while
  // still giving the first client render an identical value to hydrate against.
  const serverNow = new Date().toISOString();

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      <Header />
      <Suspense>
        <HomeClient
          initialFilters={initialFilters}
          serverNow={serverNow}
          initialView={initialView}
          initialViewport={initialViewport}
        />
      </Suspense>
    </div>
  );
}
