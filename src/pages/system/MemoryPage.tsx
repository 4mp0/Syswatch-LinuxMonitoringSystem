import { Activity, Database, MemoryStick, RefreshCw } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "../../components/common/Card";
import { HistoryChart } from "../../components/system/HistoryChart";
import { MetricTile } from "../../components/system/MetricTile";
import { SystemMetricsGuard } from "../../components/system/SystemMetricsGuard";
import { UsageBar } from "../../components/system/UsageBar";
import { useSystemStore } from "../../stores/useSystemStore";
import type { SystemMetrics } from "../../types";
import {
  formatBytes,
  formatPercent,
  formatTimestampClock,
  usageTone,
} from "../../utils/system";

function DetailRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-zinc-800/60 py-2 last:border-b-0">
      <dt className="text-sm text-zinc-400">{label}</dt>
      <dd className="font-mono text-sm text-zinc-200 tabular-nums">{value}</dd>
    </div>
  );
}

function MemoryContent({ metrics }: { metrics: SystemMetrics }) {
  const { memory } = metrics;
  const history = useSystemStore((state) => state.history.memoryUsedPercent);
  const tone = usageTone(memory.usedPercent);
  const hasSwap = memory.swapTotalBytes > 0;

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <MemoryStick className="h-3.5 w-3.5" aria-hidden="true" />
              Physical memory
            </div>
            <h2 className="mt-1 text-2xl font-semibold text-zinc-50">
              <span className={`font-mono tabular-nums ${tone.text}`}>
                {formatPercent(memory.usedPercent)}
              </span>{" "}
              used
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              {formatBytes(memory.usedBytes)} of {formatBytes(memory.totalBytes)} RAM in use ·{" "}
              {formatBytes(memory.availableBytes)} available
            </p>
            <div className="mt-3 max-w-xl">
              <UsageBar
                label="Memory utilisation"
                value={memory.usedPercent}
                valueLabel={`${formatPercent(memory.usedPercent)} of RAM used`}
              />
            </div>
            <p className="mt-2 text-xs text-zinc-400">
              Updated {formatTimestampClock(memory.timestampMs)} · refreshed every second
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricTile
          label="Used"
          icon={<MemoryStick className="h-3.5 w-3.5" aria-hidden="true" />}
          value={formatBytes(memory.usedBytes)}
          hint={`${formatPercent(memory.usedPercent)} of ${formatBytes(memory.totalBytes)}`}
          valueClassName={tone.text}
        />
        <MetricTile
          label="Available"
          icon={<Database className="h-3.5 w-3.5" aria-hidden="true" />}
          value={formatBytes(memory.availableBytes)}
          hint="Estimated memory available for new workloads"
        />
        <MetricTile
          label="Cached"
          icon={<Database className="h-3.5 w-3.5" aria-hidden="true" />}
          value={memory.cachedBytes !== null ? formatBytes(memory.cachedBytes) : "Unavailable"}
          hint={
            memory.cachedBytes !== null
              ? "Page cache reported by /proc/meminfo"
              : "Not reported by /proc/meminfo"
          }
          valueClassName={memory.cachedBytes !== null ? "text-zinc-50" : "text-zinc-400"}
        />
        <MetricTile
          label="Swap used"
          icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          value={hasSwap ? formatPercent(memory.swapUsedPercent) : "No swap"}
          hint={
            hasSwap
              ? `${formatBytes(memory.swapUsedBytes)} of ${formatBytes(memory.swapTotalBytes)}`
              : "No swap configured on this system"
          }
          valueClassName={hasSwap ? usageTone(memory.swapUsedPercent).text : "text-zinc-400"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Memory breakdown"
          icon={<MemoryStick className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          <dl>
            <DetailRow label="Total" value={formatBytes(memory.totalBytes)} />
            <DetailRow label="Used" value={formatBytes(memory.usedBytes)} />
            <DetailRow label="Available" value={formatBytes(memory.availableBytes)} />
            <DetailRow label="Free" value={formatBytes(memory.freeBytes)} />
            <DetailRow
              label="Cached"
              value={memory.cachedBytes !== null ? formatBytes(memory.cachedBytes) : "Unavailable"}
            />
          </dl>
        </Card>

        <Card title="Swap" icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}>
          {hasSwap ? (
            <>
              <UsageBar
                label="Swap utilisation"
                value={memory.swapUsedPercent}
                valueLabel={`${formatPercent(memory.swapUsedPercent)} of swap used`}
              />
              <dl className="mt-3">
                <DetailRow label="Total" value={formatBytes(memory.swapTotalBytes)} />
                <DetailRow label="Used" value={formatBytes(memory.swapUsedBytes)} />
                <DetailRow label="Free" value={formatBytes(memory.swapFreeBytes)} />
                <DetailRow label="Utilisation" value={formatPercent(memory.swapUsedPercent)} />
              </dl>
            </>
          ) : (
            <p className="text-sm text-zinc-400">
              No swap space is configured on this system.
            </p>
          )}
        </Card>
      </div>

      <Card
        title="Usage history"
        icon={<Activity className="h-3.5 w-3.5" aria-hidden="true" />}
        action={<span className="text-xs text-zinc-400">Last 2 minutes · 1 s samples</span>}
      >
        <HistoryChart data={history} label="Memory utilisation" color="#60a5fa" />
      </Card>
    </div>
  );
}

export function MemoryPage() {
  return <SystemMetricsGuard>{(metrics) => <MemoryContent metrics={metrics} />}</SystemMetricsGuard>;
}
