import { invoke } from "@tauri-apps/api/core";
import type { AppInfo, HealthStatus } from "../types";
import { normalizeBackendError } from "./errors";

async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw normalizeBackendError(error);
  }
}

/** Fetches host, application and backend details from the Rust core. */
export function getAppInfo(): Promise<AppInfo> {
  return call<AppInfo>("get_app_info");
}

/** Fetches the current backend health status. */
export function getHealth(): Promise<HealthStatus> {
  return call<HealthStatus>("get_health");
}
