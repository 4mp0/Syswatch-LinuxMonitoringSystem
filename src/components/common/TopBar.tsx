import { Terminal } from "lucide-react";
import { findNavEntry } from "../../app/navigation";
import { useAppStore } from "../../stores/useAppStore";
import { StatusPill } from "./StatusPill";

interface TopBarProps {
  onToggleTerminal: () => void;
  terminalOpen: boolean;
}

export function TopBar({ onToggleTerminal, terminalOpen }: TopBarProps) {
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
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleTerminal}
          title="Toggle Terminal (Ctrl+`)"
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
            terminalOpen
              ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
              : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100"
          }`}
        >
          <Terminal className="h-4 w-4" />
          Terminal
        </button>
        <StatusPill status={status} health={health} />
      </div>
    </header>
  );
}
