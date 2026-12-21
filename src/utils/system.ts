import type { DiskInfo, ProcessInfo } from "../types";

const BYTE_UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"] as const;

/** Formats a byte count using binary (1024-based) units. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "—";
  }
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < BYTE_UNITS.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const unit = BYTE_UNITS[unitIndex];
  if (unitIndex === 0) {
    return `${Math.round(value)} ${unit}`;
  }
  const digits = value >= 100 ? 0 : 1;
  return `${value.toFixed(digits)} ${unit}`;
}

/** Formats a bytes-per-second throughput value. */
export function formatBytesPerSecond(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "—";
  }
  return `${formatBytes(bytes)}/s`;
}

/** Formats a non-negative percentage with a fixed number of decimals. */
export function formatPercent(value: number, digits = 1): string {
  if (!Number.isFinite(value)) {
    return "—";
  }
  const safe = Math.max(0, value);
  return `${safe.toFixed(digits)}%`;
}

/** Formats a CPU frequency given in MHz as GHz when meaningful. */
export function formatFrequency(mhz: number | null): string {
  if (mhz === null || !Number.isFinite(mhz) || mhz <= 0) {
    return "—";
  }
  if (mhz >= 1000) {
    return `${(mhz / 1000).toFixed(2)} GHz`;
  }
  return `${Math.round(mhz)} MHz`;
}

/** Formats a millisecond timestamp as a local wall-clock time (HH:MM:SS). */
export function formatTimestampClock(timestampMs: number): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) {
    return "—";
  }
  return new Date(timestampMs).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export interface UsageTone {
  bar: string;
  text: string;
}

/** Colour tones used for utilisation values and bars (AA contrast on zinc surfaces). */
export function usageTone(percent: number): UsageTone {
  if (!Number.isFinite(percent)) {
    return { bar: "bg-zinc-500", text: "text-zinc-300" };
  }
  if (percent >= 90) {
    return { bar: "bg-rose-400", text: "text-rose-300" };
  }
  if (percent >= 75) {
    return { bar: "bg-amber-400", text: "text-amber-300" };
  }
  return { bar: "bg-emerald-400", text: "text-emerald-300" };
}

/** Tailwind classes for process state labels. */
export function processStatusTone(status: string): string {
  switch (status) {
    case "Running":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
    case "Zombie":
    case "Dead":
      return "border-rose-500/30 bg-rose-500/10 text-rose-300";
    case "Stopped":
    case "Disk Sleep":
    case "Tracing":
      return "border-amber-500/30 bg-amber-500/10 text-amber-300";
    default:
      return "border-zinc-700 bg-zinc-800/60 text-zinc-300";
  }
}

export type ProcessSortKey = "cpu" | "memory" | "name" | "pid" | "status";
export type SortDirection = "asc" | "desc";

export interface ProcessSort {
  key: ProcessSortKey;
  direction: SortDirection;
}

/** Default sort direction when a column is first selected. */
export function defaultSortDirection(key: ProcessSortKey): SortDirection {
  return key === "cpu" || key === "memory" ? "desc" : "asc";
}

function compareText(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });
}

/**
 * Filters processes by name, PID or parent name/PID (case-insensitive) and
 * returns a new sorted array without mutating the input.
 */
export function filterAndSortProcesses(
  processes: ProcessInfo[],
  query: string,
  sort: ProcessSort,
): ProcessInfo[] {
  const needle = query.trim().toLowerCase();

  const filtered = needle
    ? processes.filter((process) => {
        if (process.name.toLowerCase().includes(needle)) {
          return true;
        }
        if (String(process.pid).includes(needle)) {
          return true;
        }
        if (process.parentName?.toLowerCase().includes(needle)) {
          return true;
        }
        return process.parentPid !== null && String(process.parentPid).includes(needle);
      })
    : processes;

  const sorted = [...filtered].sort((a, b) => {
    let order = 0;
    switch (sort.key) {
      case "cpu":
        order = a.cpuUsagePercent - b.cpuUsagePercent;
        break;
      case "memory":
        order = a.memoryBytes - b.memoryBytes;
        break;
      case "name":
        order = compareText(a.name, b.name);
        break;
      case "pid":
        order = a.pid - b.pid;
        break;
      case "status":
        order = compareText(a.status, b.status);
        break;
    }
    if (order === 0) {
      // Stable tie-breaker independent of sort direction.
      return a.pid - b.pid;
    }
    return sort.direction === "asc" ? order : -order;
  });

  return sorted;
}

/** Aggregate capacity figures across all mounted filesystems. */
export function aggregateDisks(disks: DiskInfo[]): {
  count: number;
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  usagePercent: number;
} {
  const count = disks.length;
  const totalBytes = disks.reduce((sum, disk) => sum + Math.max(0, disk.totalBytes), 0);
  const usedBytes = disks.reduce((sum, disk) => sum + Math.max(0, disk.usedBytes), 0);
  const availableBytes = disks.reduce((sum, disk) => sum + Math.max(0, disk.availableBytes), 0);
  const usagePercent = totalBytes > 0 ? Math.min(100, (usedBytes / totalBytes) * 100) : 0;
  return { count, totalBytes, usedBytes, availableBytes, usagePercent };
}
