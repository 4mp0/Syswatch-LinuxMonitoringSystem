import { create } from "zustand";
import type { BackendError } from "../services/errors";
import type { NetworkHistory, NetworkSnapshot } from "../types";
import { appendHistoryPoint, HISTORY_LIMIT } from "../utils/history";

export type NetworkFeedStatus = "idle" | "connecting" | "live" | "error";

function emptyHistory(): NetworkHistory {
  return { downloadBytesPerSecond: [], uploadBytesPerSecond: [] };
}

function trimHistory(history: NetworkHistory): NetworkHistory {
  return {
    downloadBytesPerSecond: history.downloadBytesPerSecond.slice(-HISTORY_LIMIT),
    uploadBytesPerSecond: history.uploadBytesPerSecond.slice(-HISTORY_LIMIT),
  };
}

export interface NetworkStore {
  snapshot: NetworkSnapshot | null;
  history: NetworkHistory;
  feedStatus: NetworkFeedStatus;
  feedError: BackendError | null;
  /** Incremented to restart the feed effect (used by retry buttons). */
  feedRetryNonce: number;

  beginFeed: () => void;
  setFeedLive: () => void;
  failFeed: (error: BackendError) => void;
  retryFeed: () => void;
  setHistory: (history: NetworkHistory) => void;
  applyMetrics: (snapshot: NetworkSnapshot) => void;
}

/** State without actions; used as initial state and to reset the store in tests. */
export const initialNetworkState = {
  snapshot: null,
  history: emptyHistory(),
  feedStatus: "idle" as NetworkFeedStatus,
  feedError: null,
  feedRetryNonce: 0,
};

export const useNetworkStore = create<NetworkStore>((set) => ({
  ...initialNetworkState,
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
      snapshot: null,
      history: emptyHistory(),
    }),

  retryFeed: () =>
    set((state) => ({
      feedStatus: "connecting",
      feedError: null,
      feedRetryNonce: state.feedRetryNonce + 1,
    })),

  setHistory: (history) => set({ history: trimHistory(history) }),

  applyMetrics: (snapshot) =>
    set((state) => ({
      snapshot,
      history: {
        downloadBytesPerSecond: appendHistoryPoint(state.history.downloadBytesPerSecond, {
          timestampMs: snapshot.timestampMs,
          value: snapshot.totals.rxBytesPerSecond,
        }),
        uploadBytesPerSecond: appendHistoryPoint(state.history.uploadBytesPerSecond, {
          timestampMs: snapshot.timestampMs,
          value: snapshot.totals.txBytesPerSecond,
        }),
      },
    })),
}));
