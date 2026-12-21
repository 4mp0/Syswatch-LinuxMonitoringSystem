import { findNavEntry } from "../../app/navigation";
import { useAppStore } from "../../stores/useAppStore";
import { StatusPill } from "./StatusPill";

export function TopBar() {
  const route = useAppStore((state) => state.route);
  const status = useAppStore((state) => state.status);
  const health = useAppStore((state) => state.health);
  const entry = findNavEntry(route);

  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur px-6">
      <div className="flex min-w-0 items-baseline gap-2.5">
        <h1
          id="page-title"
          tabIndex={-1}
          className="truncate text-base font-semibold text-zinc-100 focus:outline-none"
        >
          {entry?.item.label ?? "SysWatch"}
        </h1>
        {entry?.section.label ? (
          <span className="shrink-0 text-xs text-zinc-400">{entry.section.label}</span>
        ) : null}
      </div>
      <StatusPill status={status} health={health} />
    </header>
  );
}
