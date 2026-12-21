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
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-zinc-800/80 bg-zinc-950/90 px-3 backdrop-blur sm:gap-4 sm:px-6">
      <div className="flex min-w-0 items-baseline gap-2.5">
        <h1
          id="page-title"
          tabIndex={-1}
          className="truncate rounded-sm text-base font-semibold text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-400/80 focus:ring-offset-2 focus:ring-offset-zinc-950"
        >
          {entry?.item.label ?? "SysWatch"}
        </h1>
        {entry?.section.label ? (
          <span className="hidden shrink-0 text-xs text-zinc-400 sm:inline">{entry.section.label}</span>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onToggleTerminal}
          title="Toggle Terminal (Ctrl+`)"
          aria-expanded={terminalOpen}
          aria-controls={terminalOpen ? "terminal-drawer" : undefined}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition sm:px-3 ${
            terminalOpen
              ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
              : "border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100"
          }`}
        >
          <Terminal className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline">{terminalOpen ? "Close terminal" : "Terminal"}</span>
        </button>
        <StatusPill status={status} health={health} />
      </div>
    </header>
  );
}
