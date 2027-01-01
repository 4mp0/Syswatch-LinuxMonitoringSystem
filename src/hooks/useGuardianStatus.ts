import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { useCallback, useEffect, useState } from "react";
import { getGuardianStatus } from "../services/backend";
import { normalizeBackendError } from "../services/errors";
import type { GuardianStatus } from "../types";

/** Event emitted by the Rust guardian background task. */
export const GUARDIAN_STATUS_EVENT = "guardian-status";

export interface GuardianStatusFeed {
  status: GuardianStatus | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

/**
 * Loads the latest guardian snapshot and subscribes to live updates. The
 * listener is re-established when `refresh()` is called after a failure or a
 * user-triggered stop request.
 */
export function useGuardianStatus(): GuardianStatusFeed {
  const [status, setStatus] = useState<GuardianStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const refresh = useCallback(() => {
    setError(null);
    setLoading(true);
    setReloadNonce((value) => value + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let unlisten: UnlistenFn | undefined;
    setError(null);

    void (async () => {
      try {
        const initial = await getGuardianStatus();
        if (cancelled) {
          return;
        }
        setStatus(initial);
        setLoading(false);
        unlisten = await listen<GuardianStatus>(GUARDIAN_STATUS_EVENT, (event) => {
          setStatus(event.payload);
        });
        if (cancelled) {
          unlisten();
        }
      } catch (cause) {
        if (!cancelled) {
          setError(normalizeBackendError(cause).message);
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [reloadNonce]);

  return { status, loading, error, refresh };
}
