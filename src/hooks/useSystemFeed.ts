import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { useEffect } from "react";
import { getMetricsHistory, getSystemMetrics } from "../services/backend";
import { normalizeBackendError } from "../services/errors";
import { useSystemStore } from "../stores/useSystemStore";
import type { SystemMetrics } from "../types";

/** Event emitted by the Rust collector every second. */
export const SYSTEM_METRICS_EVENT = "system-metrics";

/**
 * Starts the live system metrics feed once per app session:
 * loads the initial snapshot and history, then subscribes to `system-metrics`.
 * Re-runs when a page calls `retryFeed()` after a failure.
 */
export function useSystemFeed(): void {
  const retryNonce = useSystemStore((state) => state.feedRetryNonce);

  useEffect(() => {
    let cancelled = false;
    let unlisten: UnlistenFn | undefined;

    useSystemStore.getState().beginFeed();

    void (async () => {
      try {
        const [metrics, history] = await Promise.all([getSystemMetrics(), getMetricsHistory()]);
        if (cancelled) {
          return;
        }

        const store = useSystemStore.getState();
        store.setHistory(history);
        if (metrics) {
          store.applyMetrics(metrics);
        }

        unlisten = await listen<SystemMetrics>(SYSTEM_METRICS_EVENT, (event) => {
          useSystemStore.getState().applyMetrics(event.payload);
        });

        if (cancelled) {
          unlisten();
          return;
        }
        useSystemStore.getState().setFeedLive();
      } catch (error) {
        if (!cancelled) {
          useSystemStore.getState().failFeed(normalizeBackendError(error));
        }
      }
    })();

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [retryNonce]);
}
