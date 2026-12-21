import type { BootstrapStatus } from "../../stores/useAppStore";
import type { HealthStatus } from "../../types";
import { formatUptime } from "../../utils/format";
import { healthLabel } from "../../utils/health";

interface StatusPillProps {
  status: BootstrapStatus;
  health: HealthStatus | null;
}

const PILL_BASE =
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium";

const HEALTH_TONES: Record<HealthStatus["status"], { pill: string; dot: string }> = {
  ok: {
    pill: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    dot: "bg-emerald-400",
  },
  degraded: {
    pill: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
  unhealthy: {
    pill: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    dot: "bg-rose-400",
  },
};

/**
 * Backend connectivity indicator shown in the top bar. Visual only: the app
 * shell owns the persistent polite live region that announces these changes.
 */
export function StatusPill({ status, health }: StatusPillProps) {
  if (status === "error") {
    return (
      <span className={`${PILL_BASE} border-rose-500/30 bg-rose-500/10 text-rose-300`}>
        <span className="h-1.5 w-1.5 rounded-full bg-rose-400" aria-hidden="true" />
        Backend unreachable
      </span>
    );
  }

  if (status === "ready" && health) {
    const tone = HEALTH_TONES[health.status];
    return (
      <span
        title={`Backend uptime at last check: ${formatUptime(health.backendUptimeSeconds)}`}
        className={`${PILL_BASE} ${tone.pill}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden="true" />
        {healthLabel(health.status)}
      </span>
    );
  }

  return (
    <span className={`${PILL_BASE} border-amber-500/30 bg-amber-500/10 text-amber-300`}>
      <span
        className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400 motion-reduce:animate-none"
        aria-hidden="true"
      />
      Connecting…
    </span>
  );
}
