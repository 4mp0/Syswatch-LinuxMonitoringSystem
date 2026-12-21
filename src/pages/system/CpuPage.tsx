import { Activity, Cpu, Gauge, Layers, Timer, Zap } from "lucide-react";
import { Card } from "../../components/common/Card";
import { HistoryChart } from "../../components/system/HistoryChart";
import { MetricTile } from "../../components/system/MetricTile";
import { SystemMetricsGuard } from "../../components/system/SystemMetricsGuard";
import { UsageBar } from "../../components/system/UsageBar";
import { useSystemStore } from "../../stores/useSystemStore";
import type { SystemMetrics } from "../../types";
import {
  formatFrequency,
  formatPercent,
  formatTimestampClock,
  usageTone,
} from "../../utils/system";

function CpuContent({ metrics }: { metrics: SystemMetrics }) {
  const { cpu } = metrics;
  const history = useSystemStore((state) => state.history.cpuUsage);
  const overallTone = usageTone(cpu.usagePercent);

  const details = [
    cpu.vendor,
    `${cpu.logicalCores} logical ${cpu.logicalCores === 1 ? "core" : "cores"}`,
    cpu.physicalCores !== null
      ? `${cpu.physicalCores} physical ${cpu.physicalCores === 1 ? "core" : "cores"}`
      : null,
  ].filter(Boolean);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
              Processor
            </div>
            <h2 className="mt-1 break-words text-2xl font-semibold text-zinc-50">{cpu.model}</h2>
            <p className="mt-1 text-sm text-zinc-400">{details.join(" · ")}</p>
            <p className="mt-1 text-xs text-zinc-400">
              Updated {formatTimestampClock(cpu.timestampMs)} · refreshed every second
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-950/70 px-4 py-2.5">
            <Gauge className="h-5 w-5 text-emerald-400" aria-hidden="true" />
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Overall utilisation
              </div>
              <div className={`font-mono text-2xl font-semibold tabular-nums ${overallTone.text}`}>
                {formatPercent(cpu.usagePercent)}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricTile
          label="Load average"
          icon={<Timer className="h-3.5 w-3.5" aria-hidden="true" />}
          value={cpu.loadAverage.one.toFixed(2)}
          hint={`1 min · 5 min ${cpu.loadAverage.five.toFixed(2)} · 15 min ${cpu.loadAverage.fifteen.toFixed(2)}`}
        />
        <MetricTile
          label="Frequency"
          icon={<Zap className="h-3.5 w-3.5" aria-hidden="true" />}
          value={formatFrequency(cpu.frequencyMhz)}
          hint={cpu.frequencyMhz !== null ? "Average across cores" : "Frequency not reported"}
        />
        <MetricTile
          label="Logical cores"
          icon={<Layers className="h-3.5 w-3.5" aria-hidden="true" />}
          value={String(cpu.logicalCores)}
          hint="Hardware threads visible to Linux"
        />
        <MetricTile
          label="Physical cores"
          icon={<Cpu className="h-3.5 w-3.5" aria-hidden="true" />}
          value={cpu.physicalCores !== null ? String(cpu.physicalCores) : "—"}
          hint={cpu.physicalCores !== null ? "Reported by sysinfo" : "Unavailable on this system"}
        />
      </div>

      <Card
        title="Usage history"
        icon={<Activity className="h-3.5 w-3.5" aria-hidden="true" />}
        action={<span className="text-xs text-zinc-400">Last 2 minutes · 1 s samples</span>}
      >
        <HistoryChart data={history} label="CPU utilisation" color="#34d399" />
      </Card>

      <Card
        title="Per-core utilisation"
        icon={<Cpu className="h-3.5 w-3.5" aria-hidden="true" />}
        action={
          <span className="text-xs text-zinc-400">
            {cpu.perCorePercent.length} {cpu.perCorePercent.length === 1 ? "core" : "cores"}
          </span>
        }
      >
        {cpu.perCorePercent.length === 0 ? (
          <p className="text-sm text-zinc-400">No per-core data was reported by the kernel.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {cpu.perCorePercent.map((percent, index) => {
              const tone = usageTone(percent);
              return (
                <div
                  key={index}
                  className="rounded-lg border border-zinc-800/80 bg-zinc-950/40 px-3 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-zinc-300">Core {index}</span>
                    <span className={`font-mono tabular-nums ${tone.text}`}>
                      {formatPercent(percent)}
                    </span>
                  </div>
                  <div className="mt-2">
                    <UsageBar label={`Core ${index} utilisation`} value={percent} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}

export function CpuPage() {
  return <SystemMetricsGuard>{(metrics) => <CpuContent metrics={metrics} />}</SystemMetricsGuard>;
}
