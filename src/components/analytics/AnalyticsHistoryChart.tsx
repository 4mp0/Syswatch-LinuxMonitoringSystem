import { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { AnalyticsHistoryPoint } from "../../types";

interface AnalyticsHistoryChartProps {
  data: AnalyticsHistoryPoint[];
}

export function AnalyticsHistoryChart({ data }: AnalyticsHistoryChartProps) {
  const summary = useMemo(() => {
    if (data.length === 0) return "No persisted CPU or memory history is available yet.";
    const latest = data[data.length - 1];
    return `Latest persisted bucket average: CPU ${latest.cpuPercent.toFixed(1)}%, memory ${latest.memoryPercent.toFixed(1)}%. ${data.length} bucket averages in view.`;
  }, [data]);

  return (
    <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5">
      <h3 className="text-base font-semibold text-zinc-100">Historical CPU &amp; Memory</h3>
      <p className="mt-1 text-sm text-zinc-400">Downsampled CPU/memory averages from the last 24 hours.</p>
      <p className="sr-only" aria-live="polite">{summary}</p>
      {data.length === 0 ? (
        <p className="mt-6 rounded-lg border border-dashed border-zinc-800 p-6 text-center text-sm text-zinc-400">
          History will appear after the backend records its first sample.
        </p>
      ) : (
        <div className="mt-5 h-64" role="img" aria-label={summary}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
              <defs>
                <linearGradient id="analyticsCpuFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#34d399" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#34d399" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="analyticsMemoryFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#60a5fa" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#60a5fa" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#27272a" strokeDasharray="3 3" />
              <XAxis dataKey="timestampMs" tickFormatter={(value: number) => new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} stroke="#a1a1aa" tick={{ fontSize: 11 }} minTickGap={24} />
              <YAxis domain={[0, 100]} unit="%" stroke="#a1a1aa" tick={{ fontSize: 11 }} width={42} />
              <Tooltip labelFormatter={(value) => new Date(Number(value)).toLocaleString()} formatter={(value) => [`${Number(value).toFixed(1)}%`]} contentStyle={{ backgroundColor: "#09090b", borderColor: "#3f3f46", borderRadius: 8 }} />
              <Area type="monotone" dataKey="cpuPercent" name="CPU" stroke="#34d399" fill="url(#analyticsCpuFill)" strokeWidth={2} dot={false} isAnimationActive={false} />
              <Area type="monotone" dataKey="memoryPercent" name="Memory" stroke="#60a5fa" fill="url(#analyticsMemoryFill)" strokeWidth={2} dot={false} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  );
}
