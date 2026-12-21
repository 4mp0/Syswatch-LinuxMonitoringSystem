import { ArrowDown, ArrowUp, HardDrive, RefreshCw } from "lucide-react";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { MetricTile } from "../../components/system/MetricTile";
import { SystemMetricsGuard } from "../../components/system/SystemMetricsGuard";
import { UsageBar } from "../../components/system/UsageBar";
import { useSystemStore } from "../../stores/useSystemStore";
import type { DiskInfo, SystemMetrics } from "../../types";
import {
  aggregateDisks,
  formatBytes,
  formatBytesPerSecond,
  formatPercent,
  formatTimestampClock,
  usageTone,
} from "../../utils/system";

function DiskCard({ disk }: { disk: DiskInfo }) {
  const tone = usageTone(disk.usagePercent);
  const flags = [
    disk.isReadOnly ? "read-only" : null,
    disk.isRemovable ? "removable" : null,
  ].filter(Boolean);

  return (
    <article className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate font-mono text-sm font-semibold text-zinc-100" title={disk.mountPoint}>
            {disk.mountPoint}
          </h3>
          <p className="mt-0.5 break-words text-xs text-zinc-400">
            {disk.name || "unknown device"} · {disk.fileSystem || "unknown fs"} · {disk.kind}
            {flags.length ? ` · ${flags.join(", ")}` : ""}
          </p>
        </div>
        <span className={`font-mono text-sm font-semibold tabular-nums ${tone.text}`}>
          {formatPercent(disk.usagePercent)}
        </span>
      </header>

      <div className="mt-3">
        <UsageBar
          label={`${disk.mountPoint} usage`}
          value={disk.usagePercent}
          valueLabel={`${formatPercent(disk.usagePercent)} of ${formatBytes(disk.totalBytes)} used`}
        />
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
        <div>
          <dt className="uppercase tracking-wider text-zinc-400">Used</dt>
          <dd className="mt-0.5 font-mono text-zinc-200 tabular-nums">{formatBytes(disk.usedBytes)}</dd>
        </div>
        <div>
          <dt className="uppercase tracking-wider text-zinc-400">Available</dt>
          <dd className="mt-0.5 font-mono text-zinc-200 tabular-nums">
            {formatBytes(disk.availableBytes)}
          </dd>
        </div>
        <div>
          <dt className="uppercase tracking-wider text-zinc-400">Total</dt>
          <dd className="mt-0.5 font-mono text-zinc-200 tabular-nums">{formatBytes(disk.totalBytes)}</dd>
        </div>
      </dl>

      <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-zinc-800/60 pt-3 text-xs">
        <div>
          <dt className="flex items-center gap-1 uppercase tracking-wider text-zinc-400">
            <ArrowDown className="h-3 w-3" aria-hidden="true" />
            Read
          </dt>
          <dd className="mt-0.5 font-mono text-zinc-200 tabular-nums">
            {formatBytesPerSecond(disk.readBytesPerSecond)}
          </dd>
          <dd className="mt-0.5 text-[11px] text-zinc-400">
            Total {formatBytes(disk.totalReadBytes)}
          </dd>
        </div>
        <div>
          <dt className="flex items-center gap-1 uppercase tracking-wider text-zinc-400">
            <ArrowUp className="h-3 w-3" aria-hidden="true" />
            Write
          </dt>
          <dd className="mt-0.5 font-mono text-zinc-200 tabular-nums">
            {formatBytesPerSecond(disk.writeBytesPerSecond)}
          </dd>
          <dd className="mt-0.5 text-[11px] text-zinc-400">
            Total {formatBytes(disk.totalWrittenBytes)}
          </dd>
        </div>
      </dl>
    </article>
  );
}

function StorageContent({ metrics }: { metrics: SystemMetrics }) {
  const refreshing = useSystemStore((state) => state.refreshingDisks);
  const disksError = useSystemStore((state) => state.disksError);
  const refreshDiskSnapshot = useSystemStore((state) => state.refreshDiskSnapshot);
  const disks = metrics.disks.disks;
  const aggregate = aggregateDisks(disks);
  const tone = usageTone(aggregate.usagePercent);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
              Storage
            </div>
            <h2 className="mt-1 text-2xl font-semibold text-zinc-50">
              {disks.length} mounted {disks.length === 1 ? "filesystem" : "filesystems"}
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              {disks.length > 0
                ? `${formatBytes(aggregate.usedBytes)} used of ${formatBytes(aggregate.totalBytes)} (${formatPercent(aggregate.usagePercent)})`
                : "No mounted filesystems were reported."}
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              Updated {formatTimestampClock(metrics.disks.timestampMs)} · capacity and I/O refresh every 10 seconds
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshDiskSnapshot()}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin motion-reduce:animate-none" : ""}`}
              aria-hidden="true"
            />
            {refreshing ? "Refreshing…" : "Refresh disks"}
          </button>
        </div>
      </section>

      {disksError ? (
        <ErrorBanner
          message={disksError.message}
          onRetry={() => void refreshDiskSnapshot()}
        />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricTile
          label="Filesystems"
          icon={<HardDrive className="h-3.5 w-3.5" aria-hidden="true" />}
          value={String(aggregate.count)}
          hint="Mounted disks and partitions visible to sysinfo"
        />
        <MetricTile
          label="Total capacity"
          icon={<HardDrive className="h-3.5 w-3.5" aria-hidden="true" />}
          value={disks.length > 0 ? formatBytes(aggregate.totalBytes) : "—"}
          hint={
            disks.length > 0 ? "Sum across mounted filesystems" : "No mounted filesystems to report"
          }
        />
        <MetricTile
          label="Used"
          icon={<HardDrive className="h-3.5 w-3.5" aria-hidden="true" />}
          value={disks.length > 0 ? formatBytes(aggregate.usedBytes) : "—"}
          hint={
            disks.length > 0
              ? `${formatPercent(aggregate.usagePercent)} of total capacity`
              : "No mounted filesystems to report"
          }
          valueClassName={disks.length > 0 ? tone.text : "text-zinc-400"}
        />
        <MetricTile
          label="Available"
          icon={<HardDrive className="h-3.5 w-3.5" aria-hidden="true" />}
          value={disks.length > 0 ? formatBytes(aggregate.availableBytes) : "—"}
          hint={
            disks.length > 0
              ? "Free space across mounted filesystems"
              : "No mounted filesystems to report"
          }
        />
      </div>

      {disks.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-400">
          No mounted filesystems were reported by the operating system.
        </p>
      ) : (
        <section aria-label="Mounted filesystems" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Mounted filesystems
            </h2>
            <span className="text-xs text-zinc-400">
              Read/write rates are sampled over the refresh interval
            </span>
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            {disks.map((disk) => (
              <DiskCard key={`${disk.mountPoint}-${disk.name}`} disk={disk} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function StoragePage() {
  return <SystemMetricsGuard>{(metrics) => <StorageContent metrics={metrics} />}</SystemMetricsGuard>;
}
