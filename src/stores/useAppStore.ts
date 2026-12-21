import { create } from "zustand";
import { DEFAULT_ROUTE, type RouteId } from "../app/navigation";
import { getAppInfo, getHealth } from "../services/backend";
import { type BackendError, normalizeBackendError } from "../services/errors";
import type { AppInfo, HealthStatus } from "../types";

export type BootstrapStatus = "idle" | "loading" | "ready" | "error";

export interface AppStore {
  route: RouteId;
  status: BootstrapStatus;
  /** Structured last bootstrap failure (message + stable code), if any. */
  error: BackendError | null;
  appInfo: AppInfo | null;
  health: HealthStatus | null;
  /** Client timestamp (ms) of the last successful bootstrap. */
  fetchedAt: number | null;
  navigate: (route: RouteId) => void;
  bootstrap: () => Promise<void>;
}

/** State without actions, used both as initial state and to reset the store in tests. */
export const initialAppState = {
  route: DEFAULT_ROUTE,
  status: "idle" as BootstrapStatus,
  error: null,
  appInfo: null,
  health: null,
  fetchedAt: null,
};

export const useAppStore = create<AppStore>((set, get) => ({
  ...initialAppState,
  navigate: (route) => set({ route }),
  bootstrap: async () => {
    // Guard against StrictMode double-effects and manual retries while in flight.
    if (get().status === "loading") {
      return;
    }
    set({ status: "loading", error: null });
    try {
      const [appInfo, health] = await Promise.all([getAppInfo(), getHealth()]);
      set({ appInfo, health, status: "ready", error: null, fetchedAt: Date.now() });
    } catch (error) {
      // Drop previously fetched data so no consumer can show stale values while
      // the backend is reported as unreachable.
      set({
        status: "error",
        error: normalizeBackendError(error),
        appInfo: null,
        health: null,
        fetchedAt: null,
      });
    }
  },
}));
