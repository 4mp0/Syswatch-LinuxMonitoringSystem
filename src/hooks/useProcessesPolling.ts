import { useEffect } from "react";
import { useSystemStore } from "../stores/useSystemStore";

/** Processes refresh cadence from the specification (2 seconds). */
export const PROCESS_POLL_INTERVAL_MS = 2_000;

/**
 * Loads the process list immediately and polls at the given interval while
 * mounted. Polling pauses while the page is hidden in the background.
 */
export function useProcessesPolling(
  enabled = true,
  intervalMs: number = PROCESS_POLL_INTERVAL_MS,
): void {
  const loadProcesses = useSystemStore((state) => state.loadProcesses);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    void loadProcesses();

    const timer = window.setInterval(() => {
      if (document.visibilityState === "hidden") {
        return;
      }
      void loadProcesses();
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [enabled, intervalMs, loadProcesses]);
}
