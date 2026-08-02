import { useSyncExternalStore } from 'react';

// A store that never changes: the snapshot alone carries the signal.
const subscribe = () => () => {};
const getSnapshot = () => true;
const getServerSnapshot = () => false;

/**
 * False during the server render and the first client render, true afterwards.
 *
 * Time-dependent values — which quiz is on tonight, what the next date is —
 * must not be computed during the initial render. `/quiz/[city]/[venue]/[event]`
 * is statically generated, so a build-time computation would freeze "On tonight"
 * into the HTML forever, and a plain render-time one would disagree between the
 * server output and client hydration whenever a page load straddles midnight.
 *
 * `useSyncExternalStore` is the hydration-safe way to express this. Unlike
 * setting state from `useEffect`, it does not trigger a cascading second render.
 */
export function useMounted(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
