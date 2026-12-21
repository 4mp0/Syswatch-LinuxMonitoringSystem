import type {
  HistoryPoint,
  NetworkHistory,
  NetworkInterfaceInfo,
  NetworkSnapshot,
} from "../types";
import { HISTORY_LIMIT } from "./history";

/** One combined download/upload sample for the traffic chart. */
export interface TrafficPoint {
  timestampMs: number;
  download: number;
  upload: number;
}

/** Formats a packet counter with a singular/plural label. */
export function formatPacketCount(count: number): string {
  if (!Number.isFinite(count) || count < 0) {
    return "—";
  }
  const rounded = Math.round(count);
  return `${rounded.toLocaleString("en-US")} ${rounded === 1 ? "packet" : "packets"}`;
}

/** Formats a link speed given in megabits per second. */
export function formatLinkSpeed(mbps: number | null): string {
  if (mbps === null || !Number.isFinite(mbps) || mbps <= 0) {
    return "—";
  }
  if (mbps >= 1000) {
    const value = mbps / 1000;
    const digits = Number.isInteger(value) ? 0 : 1;
    return `${value.toFixed(digits)} Gb/s`;
  }
  return `${Math.round(mbps)} Mb/s`;
}

/** Human-friendly link state for an interface badge. */
export function interfaceStatusLabel(iface: NetworkInterfaceInfo): string {
  if (iface.isLoopback) {
    return "Loopback";
  }
  if (iface.isUp) {
    return "Up";
  }
  switch (iface.operState) {
    case "down":
      return "Down";
    case "dormant":
      return "Dormant";
    case "lowerlayerdown":
      return "Lower layer down";
    case "notpresent":
      return "Not present";
    case "testing":
      return "Testing";
    default:
      return "Unknown";
  }
}

/** Tailwind badge classes for the interface status (AA contrast on zinc surfaces). */
export function interfaceStatusTone(iface: NetworkInterfaceInfo): string {
  if (iface.isLoopback) {
    return "border-zinc-600 bg-zinc-800/70 text-zinc-300";
  }
  if (iface.isUp) {
    return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
  }
  if (iface.operState === "down") {
    return "border-rose-500/30 bg-rose-500/10 text-rose-300";
  }
  return "border-amber-500/30 bg-amber-500/10 text-amber-300";
}

/** Resolves the snapshot's primary interface, falling back to the first active non-loopback link. */
export function findPrimaryInterface(snapshot: NetworkSnapshot): NetworkInterfaceInfo | null {
  const named = snapshot.interfaces.find((iface) => iface.name === snapshot.primaryInterface);
  if (named) {
    return named;
  }
  return snapshot.interfaces.find((iface) => !iface.isLoopback && iface.isUp) ?? null;
}

/**
 * Merges the backend's separate download/upload series into sorted points for
 * the combined traffic chart. Invalid points are skipped and the result is
 * capped to the history limit.
 */
export function mergeTrafficHistory(history: NetworkHistory): TrafficPoint[] {
  const byTimestamp = new Map<number, TrafficPoint>();

  const addSeries = (points: HistoryPoint[], key: "download" | "upload") => {
    for (const point of points) {
      if (
        !Number.isFinite(point.timestampMs) ||
        point.timestampMs <= 0 ||
        !Number.isFinite(point.value) ||
        point.value < 0
      ) {
        continue;
      }
      const existing = byTimestamp.get(point.timestampMs) ?? {
        timestampMs: point.timestampMs,
        download: 0,
        upload: 0,
      };
      existing[key] = point.value;
      byTimestamp.set(point.timestampMs, existing);
    }
  };

  addSeries(history.downloadBytesPerSecond, "download");
  addSeries(history.uploadBytesPerSecond, "upload");

  const merged = [...byTimestamp.values()].sort((a, b) => a.timestampMs - b.timestampMs);
  return merged.length > HISTORY_LIMIT ? merged.slice(merged.length - HISTORY_LIMIT) : merged;
}
