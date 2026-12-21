import { useId } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { HistoryPoint } from "../../types";
import { formatPercent, formatTimestampClock } from "../../utils/system";

interface HistoryChartProps {
  data: HistoryPoint[];
  label: string;
  /** Stroke colour as a hex value, e.g. `#34d399`. */
  color: string;
  valueSuffix?: string;
  emptyMessage?: string;
  height?: number;
}

/** Accessible area chart for a bounded 0–100% history series. */
export function HistoryChart({
  data,
  label,
  color,
  valueSuffix = "%",
  emptyMessage = "Collecting history — the first samples arrive within a few seconds.",
  height = 220,
}: HistoryChartProps) {
  const gradientId = `history-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;

  if (data.length === 0) {
    return (
      <div
        className="flex h-56 items-center justify-center rounded-lg border border-dashed border-zinc-800 px-4 text-center text-sm text-zinc-400"
        style={{ height }}
      >
        {emptyMessage}
      </div>
    );
  }

  const values = data.map((point) => point.value).filter((value) => Number.isFinite(value));
  const latest = values.at(-1) ?? 0;
  const minimum = values.length ? Math.min(...values) : 0;
  const maximum = values.length ? Math.max(...values) : 0;
  const summary = `${label} history over ${data.length} samples. Latest ${latest.toFixed(1)}${valueSuffix}, minimum ${minimum.toFixed(1)}${valueSuffix}, maximum ${maximum.toFixed(1)}${valueSuffix}.`;

  return (
    <div>
      <p className="sr-only">{summary}</p>
      <div className="w-full" style={{ height }} role="img" aria-label={summary}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.35} />
                <stop offset="100%" stopColor={color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#27272a" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="timestampMs"
              tickFormatter={(value) => formatTimestampClock(Number(value))}
              tick={{ fill: "#a1a1aa", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              minTickGap={36}
            />
            <YAxis
              domain={[0, 100]}
              tickFormatter={(value) => `${Math.round(Number(value))}%`}
              tick={{ fill: "#a1a1aa", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={48}
            />
            <Tooltip
              cursor={{ stroke: "#52525b", strokeWidth: 1 }}
              contentStyle={{
                backgroundColor: "#18181b",
                border: "1px solid #3f3f46",
                borderRadius: 8,
                fontSize: 12,
              }}
              labelStyle={{ color: "#e4e4e7" }}
              labelFormatter={(value) => formatTimestampClock(Number(value))}
              formatter={(value) => [formatPercent(Number(value)), label]}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke={color}
              strokeWidth={2}
              fill={`url(#${gradientId})`}
              isAnimationActive={false}
              dot={false}
              activeDot={{ r: 3, strokeWidth: 0 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
