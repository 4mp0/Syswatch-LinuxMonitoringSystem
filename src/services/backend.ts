import { invoke } from "@tauri-apps/api/core";
import type {
  AppInfo,
  DisksSnapshot,
  HealthStatus,
  MetricsHistory,
  ProcessesSnapshot,
  SystemMetrics,
} from "../types";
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

/** Latest combined CPU, memory and disk snapshot, or `null` before the first sample. */
export function getSystemMetrics(): Promise<SystemMetrics | null> {
  return call<SystemMetrics | null>("get_system_metrics");
}

/** In-memory CPU and memory history (up to 120 one-second samples). */
export function getMetricsHistory(): Promise<MetricsHistory> {
  return call<MetricsHistory>("get_metrics_history");
}

/** Process list, refreshed by the backend at most once every 2 seconds. */
export function getProcesses(): Promise<ProcessesSnapshot> {
  return call<ProcessesSnapshot>("get_processes");
}

/** Forces a disk list / I/O refresh and returns the new snapshot. */
export function refreshDisks(): Promise<DisksSnapshot> {
  return call<DisksSnapshot>("refresh_disks");
}
