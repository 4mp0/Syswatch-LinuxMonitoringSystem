import { create } from "zustand";
import { getProcesses, refreshDisks } from "../services/backend";
import { type BackendError, normalizeBackendError } from "../services/errors";
import type {
  DisksSnapshot,
  HistoryPoint,
  MetricsHistory,
  ProcessesSnapshot,
  SystemMetrics,
} from "../types";

/** Matches the backend ring buffer capacity (2 minutes at 1 Hz). */
export const HISTORY_LIMIT = 120;

export type FeedStatus = "idle" | "connecting" | "live" | "error";
export type ProcessesStatus = "idle" | "loading" | "ready" | "error";

const EMPTY_HISTORY: MetricsHistory = { cpuUsage: [], memoryUsedPercent: [] };

/** Appends a sample, replacing an existing sample with the same timestamp and trimming to HISTORY_LIMIT. */
export function appendHistoryPoint(points: HistoryPoint[], point: HistoryPoint): HistoryPoint[] {
  if (!Number.isFinite(point.timestampMs) || point.timestampMs <= 0 || !Number.isFinite(point.value)) {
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

export interface SystemStore {
  metrics: SystemMetrics | null;
  history: MetricsHistory;
  feedStatus: FeedStatus;
  feedError: BackendError | null;
  /** Incremented to restart the feed effect (used by retry buttons). */
  feedRetryNonce: number;

  processes: ProcessesSnapshot | null;
  processesStatus: ProcessesStatus;
  processesError: BackendError | null;

  refreshingDisks: boolean;
  disksError: BackendError | null;

  beginFeed: () => void;
  setFeedLive: () => void;
  failFeed: (error: BackendError) => void;
  retryFeed: () => void;
  setHistory: (history: MetricsHistory) => void;
  applyMetrics: (metrics: SystemMetrics) => void;
  loadProcesses: () => Promise<void>;
  refreshDiskSnapshot: () => Promise<void>;
}

function emptyHistory(): MetricsHistory {
  return { ...EMPTY_HISTORY, cpuUsage: [], memoryUsedPercent: [] };
}

/** State without actions; used as initial state and to reset the store in tests. */
export const initialSystemState = {
  metrics: null,
  history: emptyHistory(),
  feedStatus: "idle" as FeedStatus,
  feedError: null,
  feedRetryNonce: 0,
  processes: null,
  processesStatus: "idle" as ProcessesStatus,
  processesError: null,
  refreshingDisks: false,
  disksError: null,
};

export const useSystemStore = create<SystemStore>((set, get) => ({
  ...initialSystemState,
  history: emptyHistory(),

  beginFeed: () =>
    set((state) => ({
      feedStatus: "connecting",
      feedError: null,
      feedRetryNonce: state.feedRetryNonce,
    })),

  setFeedLive: () => set({ feedStatus: "live", feedError: null }),

  failFeed: (error) =>
    set({
      feedStatus: "error",
      feedError: error,
      metrics: null,
      history: { cpuUsage: [], memoryUsedPercent: [] },
    }),

  retryFeed: () =>
    set((state) => ({
      feedStatus: "connecting",
      feedError: null,
      feedRetryNonce: state.feedRetryNonce + 1,
    })),

  setHistory: (history) =>
    set({
      history: {
        cpuUsage: history.cpuUsage.slice(-HISTORY_LIMIT),
        memoryUsedPercent: history.memoryUsedPercent.slice(-HISTORY_LIMIT),
      },
    }),

  applyMetrics: (metrics) =>
    set((state) => ({
      metrics,
      history: {
        cpuUsage: appendHistoryPoint(state.history.cpuUsage, {
          timestampMs: metrics.cpu.timestampMs,
          value: metrics.cpu.usagePercent,
        }),
        memoryUsedPercent: appendHistoryPoint(state.history.memoryUsedPercent, {
          timestampMs: metrics.memory.timestampMs,
          value: metrics.memory.usedPercent,
        }),
      },
    })),

  loadProcesses: async () => {
    if (get().processesStatus === "loading") {
      return;
    }
    set({ processesStatus: "loading", processesError: null });
    try {
      const snapshot = await getProcesses();
      set({ processes: snapshot, processesStatus: "ready", processesError: null });
    } catch (error) {
      set({
        processes: null,
        processesStatus: "error",
        processesError: normalizeBackendError(error),
      });
    }
  },

  refreshDiskSnapshot: async () => {
    if (get().refreshingDisks) {
      return;
    }
    set({ refreshingDisks: true, disksError: null });
    try {
      const disks: DisksSnapshot = await refreshDisks();
      set((state) => ({
        refreshingDisks: false,
        metrics: state.metrics ? { ...state.metrics, disks } : state.metrics,
      }));
    } catch (error) {
      set({ refreshingDisks: false, disksError: normalizeBackendError(error) });
    }
  },
}));
