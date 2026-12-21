import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { useEffect } from "react";
import { getNetworkHistory, getNetworkMetrics } from "../services/backend";
import { normalizeBackendError } from "../services/errors";
import { useNetworkStore } from "../stores/useNetworkStore";
import type { NetworkSnapshot } from "../types";

/** Event emitted by the Rust network collector every second. */
export const NETWORK_METRICS_EVENT = "network-metrics";

/**
 * Starts the live network metrics feed once per app session:
 * loads the initial snapshot and history, then subscribes to `network-metrics`.
 * Re-runs when a page calls `retryFeed()` after a failure.
 */
export function useNetworkFeed(): void {
  const retryNonce = useNetworkStore((state) => state.feedRetryNonce);

  useEffect(() => {
    let cancelled = false;
    let unlisten: UnlistenFn | undefined;

    useNetworkStore.getState().beginFeed();

    void (async () => {
      try {
        const [snapshot, history] = await Promise.all([getNetworkMetrics(), getNetworkHistory()]);
        if (cancelled) {
          return;
        }

        const store = useNetworkStore.getState();
        store.setHistory(history);
        if (snapshot) {
          store.applyMetrics(snapshot);
        }

        unlisten = await listen<NetworkSnapshot>(NETWORK_METRICS_EVENT, (event) => {
          useNetworkStore.getState().applyMetrics(event.payload);
        });

        if (cancelled) {
          unlisten();
          return;
        }
        useNetworkStore.getState().setFeedLive();
      } catch (error) {
        if (!cancelled) {
          useNetworkStore.getState().failFeed(normalizeBackendError(error));
        }
      }
    })();

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [retryNonce]);
}
