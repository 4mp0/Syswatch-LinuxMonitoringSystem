import { usageTone } from "../../utils/system";

interface UsageBarProps {
  label: string;
  value: number;
  valueLabel?: string;
}

/** Accessible horizontal utilisation bar (0–100). */
export function UsageBar({ label, value, valueLabel }: UsageBarProps) {
  const percent = Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
  const tone = usageTone(percent);

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      aria-valuetext={valueLabel ?? `${percent.toFixed(1)}%`}
      className="h-2 w-full overflow-hidden rounded-full bg-zinc-800"
    >
      <div
        className={`h-full rounded-full ${tone.bar} transition-[width] duration-500 motion-reduce:transition-none`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
