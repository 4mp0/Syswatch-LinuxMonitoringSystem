import type { HistoryPoint } from "../types";

/** Matches the backend ring buffer capacity (2 minutes at 1 Hz). */
export const HISTORY_LIMIT = 120;

/** Appends a sample, replacing an existing sample with the same timestamp and trimming to HISTORY_LIMIT. */
export function appendHistoryPoint(points: HistoryPoint[], point: HistoryPoint): HistoryPoint[] {
  if (
    !Number.isFinite(point.timestampMs) ||
    point.timestampMs <= 0 ||
    !Number.isFinite(point.value)
  ) {
    return points;
  }
  let next: HistoryPoint[];
  const last = points.at(-1);
  if (last && last.timestampMs === point.timestampMs) {
    next = [...points.slice(0, -1), point];
  } else {
    next = [...points, point];
  }
  return next.length > HISTORY_LIMIT ? next.slice(next.length - HISTORY_LIMIT) : next;
}
