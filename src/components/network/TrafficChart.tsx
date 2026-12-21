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
import type { NetworkHistory } from "../../types";
import { mergeTrafficHistory } from "../../utils/network";
import { formatBytes, formatTimestampClock } from "../../utils/system";

interface TrafficChartProps {
  history: NetworkHistory;
  height?: number;
  emptyMessage?: string;
}

const DOWNLOAD_COLOR = "#34d399";
const UPLOAD_COLOR = "#38bdf8";

/** Accessible combined download/upload throughput chart for the last two minutes. */
export function TrafficChart({
  history,
  height = 240,
  emptyMessage = "Collecting traffic history — the first samples arrive within a few seconds.",
}: TrafficChartProps) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const downloadGradientId = `traffic-download-${id}`;
  const uploadGradientId = `traffic-upload-${id}`;
  const data = mergeTrafficHistory(history);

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

  const latest = data.at(-1) ?? { download: 0, upload: 0 };
  const peakDownload = Math.max(...data.map((point) => point.download));
  const peakUpload = Math.max(...data.map((point) => point.upload));
  const summary = `Download and upload throughput history over ${data.length} samples. Latest download ${formatBytes(latest.download)}/s, latest upload ${formatBytes(latest.upload)}/s. Peak download ${formatBytes(peakDownload)}/s, peak upload ${formatBytes(peakUpload)}/s.`;

  return (
    <div>
      <p className="sr-only">{summary}</p>
      <div className="w-full" style={{ height }} role="img" aria-label={summary}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
            <defs>
              <linearGradient id={downloadGradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={DOWNLOAD_COLOR} stopOpacity={0.35} />
                <stop offset="100%" stopColor={DOWNLOAD_COLOR} stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id={uploadGradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={UPLOAD_COLOR} stopOpacity={0.3} />
                <stop offset="100%" stopColor={UPLOAD_COLOR} stopOpacity={0.02} />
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
              domain={[0, "auto"]}
              tickFormatter={(value) => formatBytes(Number(value))}
              tick={{ fill: "#a1a1aa", fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              width={64}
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
              formatter={(value, name) => [
                `${formatBytes(Number(value))}/s`,
                name === "download" ? "Download" : "Upload",
              ]}
            />
            <Area
              type="monotone"
              dataKey="download"
              stroke={DOWNLOAD_COLOR}
              strokeWidth={2}
              fill={`url(#${downloadGradientId})`}
              isAnimationActive={false}
              dot={false}
              activeDot={{ r: 3, strokeWidth: 0 }}
            />
            <Area
              type="monotone"
              dataKey="upload"
              stroke={UPLOAD_COLOR}
              strokeWidth={2}
              fill={`url(#${uploadGradientId})`}
              isAnimationActive={false}
              dot={false}
              activeDot={{ r: 3, strokeWidth: 0 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-2 flex items-center gap-4 text-xs text-zinc-400" aria-hidden="true">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded bg-emerald-400" />
          Download
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded bg-sky-400" />
          Upload
        </span>
      </div>
    </div>
  );
}
