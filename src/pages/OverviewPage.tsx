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
import { ErrorBanner } from "../components/common/ErrorBanner";
import { PageGuard } from "../components/common/PageGuard";
import { useNow } from "../hooks/useNow";
import { useAppStore } from "../stores/useAppStore";
import { useNetworkStore } from "../stores/useNetworkStore";
import { useSystemStore } from "../stores/useSystemStore";
import type { AppInfo } from "../types";
import { formatUptime } from "../utils/format";
import { findPrimaryInterface, formatPacketCount, interfaceStatusLabel } from "../utils/network";
import {
  aggregateDisks,
  formatBytes,
  formatBytesPerSecond,
  formatPercent,
  usageTone,
} from "../utils/system";

interface PlannedMetric {
  label: string;
  icon: LucideIcon;
  milestone: "M6" | "M7";
  hint: string;
}

interface LiveMetric {
  label: string;
  icon: LucideIcon;
  value: string;
  hint: string;
  tone?: string;
}

/**
 * Dashboard metric slots that are delivered by later milestones. They render
 * an explicit pending state rather than fabricated values until their
 * collector lands.
 */
const PLANNED_METRICS: PlannedMetric[] = [
  { label: "CPU temperature", icon: Thermometer, milestone: "M7", hint: "hwmon sensor readings" },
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

function LiveMetricCard({ label, icon: Icon, value, hint, tone = "text-zinc-50" }: LiveMetric) {
  return (
    <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-4">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
        <Icon className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
        {label}
      </div>
      <div
        className={`mt-3 truncate font-mono text-2xl font-semibold tabular-nums ${tone}`}
        title={value}
      >
        {value}
      </div>
      <p className="mt-1 text-xs text-zinc-400">{hint}</p>
    </div>
  );
}

function OverviewContent({ appInfo }: { appInfo: AppInfo }) {
  const fetchedAt = useAppStore((state) => state.fetchedAt);
  const metrics = useSystemStore((state) => state.metrics);
  const feedStatus = useSystemStore((state) => state.feedStatus);
  const feedError = useSystemStore((state) => state.feedError);
  const retryFeed = useSystemStore((state) => state.retryFeed);
  const networkSnapshot = useNetworkStore((state) => state.snapshot);
  const networkFeedStatus = useNetworkStore((state) => state.feedStatus);
  const networkFeedError = useNetworkStore((state) => state.feedError);
  const retryNetworkFeed = useNetworkStore((state) => state.retryFeed);
  const now = useNow(1_000);
  const elapsedSinceFetch = fetchedAt ? Math.max(0, Math.floor((now - fetchedAt) / 1_000)) : 0;
  const uptime = formatUptime(appInfo.uptimeSeconds + elapsedSinceFetch);

  const pendingHint =
    feedStatus === "error" ? "Live metrics unavailable" : "Waiting for the first sample…";
  const networkPendingHint =
    networkFeedStatus === "error"
      ? "Network metrics unavailable"
      : "Waiting for the first network sample…";

  const storage = metrics ? aggregateDisks(metrics.disks.disks) : null;
  const primaryInterface = networkSnapshot ? findPrimaryInterface(networkSnapshot) : null;
  const liveMetrics: LiveMetric[] = [
    {
      label: "CPU utilisation",
      icon: Cpu,
      value: metrics ? formatPercent(metrics.cpu.usagePercent) : "—",
      hint: metrics
        ? `${metrics.cpu.logicalCores} logical cores · load ${metrics.cpu.loadAverage.one.toFixed(2)}`
        : pendingHint,
      tone: metrics ? usageTone(metrics.cpu.usagePercent).text : "text-zinc-400",
    },
    {
      label: "Memory usage",
      icon: MemoryStick,
      value: metrics ? formatPercent(metrics.memory.usedPercent) : "—",
      hint: metrics
        ? `${formatBytes(metrics.memory.usedBytes)} of ${formatBytes(metrics.memory.totalBytes)}`
        : pendingHint,
      tone: metrics ? usageTone(metrics.memory.usedPercent).text : "text-zinc-400",
    },
    {
      label: "Storage usage",
      icon: HardDrive,
      value: storage && storage.count > 0 ? formatPercent(storage.usagePercent) : "—",
      hint:
        storage && storage.count > 0
          ? `${formatBytes(storage.usedBytes)} of ${formatBytes(storage.totalBytes)} · ${storage.count} ${storage.count === 1 ? "filesystem" : "filesystems"}`
          : metrics
            ? "No mounted filesystems reported"
            : pendingHint,
      tone:
        storage && storage.count > 0 ? usageTone(storage.usagePercent).text : "text-zinc-400",
    },
    {
      label: "Download",
      icon: ArrowDown,
      value: networkSnapshot
        ? formatBytesPerSecond(networkSnapshot.totals.rxBytesPerSecond)
        : "—",
      hint: networkSnapshot
        ? `${formatBytes(networkSnapshot.totals.rxBytes)} received · ${formatPacketCount(networkSnapshot.totals.rxPackets)}`
        : networkPendingHint,
      tone: networkSnapshot ? "text-emerald-300" : "text-zinc-400",
    },
    {
      label: "Upload",
      icon: ArrowUp,
      value: networkSnapshot
        ? formatBytesPerSecond(networkSnapshot.totals.txBytesPerSecond)
        : "—",
      hint: networkSnapshot
        ? `${formatBytes(networkSnapshot.totals.txBytes)} transmitted · ${formatPacketCount(networkSnapshot.totals.txPackets)}`
        : networkPendingHint,
      tone: networkSnapshot ? "text-sky-300" : "text-zinc-400",
    },
    {
      label: "Active interface",
      icon: Network,
      value: primaryInterface ? primaryInterface.name : "—",
      hint: primaryInterface
        ? `${interfaceStatusLabel(primaryInterface)} · ${primaryInterface.ipv4Addresses[0] ?? primaryInterface.macAddress ?? "no address"}`
        : networkSnapshot
          ? "No active non-loopback interface"
          : networkPendingHint,
      tone: primaryInterface ? "text-zinc-50" : "text-zinc-400",
    },
  ];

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

      {feedStatus === "error" ? (
        <ErrorBanner
          message={feedError?.message ?? "Live system metrics are unavailable."}
          onRetry={retryFeed}
        />
      ) : null}
      {networkFeedStatus === "error" ? (
        <ErrorBanner
          message={networkFeedError?.message ?? "Live network metrics are unavailable."}
          onRetry={retryNetworkFeed}
        />
      ) : null}

      <section aria-label="Resource and network metrics">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">At a glance</h2>
          <span className="text-xs text-zinc-400">
            System and network metrics update every second · sensors and alerts arrive with later milestones
          </span>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {liveMetrics.map((metric) => (
            <LiveMetricCard key={metric.label} {...metric} />
          ))}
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
