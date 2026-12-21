import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Cpu,
  HardDrive,
  LayoutDashboard,
  MemoryStick,
  Network,
  Thermometer,
  Timer,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { milestoneLabel } from "../app/navigation";
import { PageGuard } from "../components/common/PageGuard";
import { useNow } from "../hooks/useNow";
import { useAppStore } from "../stores/useAppStore";
import type { AppInfo } from "../types";
import { formatUptime } from "../utils/format";

interface PlannedMetric {
  label: string;
  icon: LucideIcon;
  milestone: "M2" | "M3" | "M6" | "M7";
  hint: string;
}

/**
 * Dashboard metric slots defined by the specification. Each one is backed by
 * a real collector once its milestone lands; until then it renders an explicit
 * pending state rather than fabricated values.
 */
const PLANNED_METRICS: PlannedMetric[] = [
  { label: "CPU utilisation", icon: Cpu, milestone: "M2", hint: "Overall and per-core usage" },
  { label: "Memory usage", icon: MemoryStick, milestone: "M2", hint: "RAM and swap consumption" },
  { label: "Storage usage", icon: HardDrive, milestone: "M2", hint: "Disk capacity and I/O" },
  { label: "CPU temperature", icon: Thermometer, milestone: "M7", hint: "hwmon sensor readings" },
  { label: "Download", icon: ArrowDown, milestone: "M3", hint: "Real-time inbound throughput" },
  { label: "Upload", icon: ArrowUp, milestone: "M3", hint: "Real-time outbound throughput" },
  { label: "Active interface", icon: Network, milestone: "M3", hint: "Link state and addressing" },
  { label: "Recent alerts", icon: AlertTriangle, milestone: "M6", hint: "Threshold-based health alerts" },
];

function PlannedMetricCard({ label, icon: Icon, milestone, hint }: PlannedMetric) {
  return (
    <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
          <Icon className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
          {label}
        </span>
        <span
          className="rounded-md border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-zinc-400"
          title={`Collector arrives with ${milestone}`}
        >
          <span aria-hidden="true">{milestone}</span>
          <span className="sr-only">Planned for {milestoneLabel(milestone)}</span>
        </span>
      </div>
      <div className="mt-3 flex items-baseline justify-between gap-2">
        <span className="text-2xl font-semibold text-zinc-500" aria-hidden="true">
          —
        </span>
      </div>
      <p className="mt-1 text-xs text-zinc-400">{hint} · not yet collected</p>
    </div>
  );
}

function OverviewContent({ appInfo }: { appInfo: AppInfo }) {
  const fetchedAt = useAppStore((state) => state.fetchedAt);
  const now = useNow(1_000);
  const elapsedSinceFetch = fetchedAt ? Math.max(0, Math.floor((now - fetchedAt) / 1_000)) : 0;
  const uptime = formatUptime(appInfo.uptimeSeconds + elapsedSinceFetch);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
              System overview
            </div>
            <h2 className="mt-1 truncate text-2xl font-semibold text-zinc-50" title={appInfo.hostname}>
              {appInfo.hostname}
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              {appInfo.osName} · kernel {appInfo.kernelVersion} · {appInfo.architecture}
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-950/70 px-4 py-2.5">
            <Timer className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">System uptime</div>
              <div className="font-mono text-lg text-zinc-100">{uptime}</div>
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Resource and network metrics">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">At a glance</h2>
          <span className="text-xs text-zinc-400">Metric collectors arrive with Milestones 2–7</span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {PLANNED_METRICS.map((metric) => (
            <PlannedMetricCard key={metric.label} {...metric} />
          ))}
        </div>
      </section>
    </div>
  );
}

export function OverviewPage() {
  return <PageGuard>{(data) => <OverviewContent appInfo={data.appInfo} />}</PageGuard>;
}
