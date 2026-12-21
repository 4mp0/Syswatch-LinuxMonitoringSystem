import type { ReactNode } from "react";

interface MetricTileProps {
  label: string;
  value: string;
  hint?: string;
  icon?: ReactNode;
  valueClassName?: string;
}

/** Compact stat tile used by dashboard and system monitoring pages. */
export function MetricTile({
  label,
  value,
  hint,
  icon,
  valueClassName = "text-zinc-50",
}: MetricTileProps) {
  return (
    <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-4">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
        {icon}
        {label}
      </div>
      <div
        className={`mt-2 truncate font-mono text-2xl font-semibold tabular-nums ${valueClassName}`}
        title={value}
      >
        {value}
      </div>
      {hint ? <p className="mt-1 text-xs text-zinc-400">{hint}</p> : null}
    </div>
  );
}
