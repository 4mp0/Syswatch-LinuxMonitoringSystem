/** Neutral loading skeleton shown while the backend bootstrap is in flight. */
export function PageSkeleton() {
  return (
    <div role="status" className="animate-pulse space-y-4 motion-reduce:animate-none">
      <div className="h-24 rounded-xl border border-zinc-800/80 bg-zinc-900/40" aria-hidden="true" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-hidden="true">
        {Array.from({ length: 8 }).map((_, index) => (
          <div key={index} className="h-28 rounded-xl border border-zinc-800/80 bg-zinc-900/40" />
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
