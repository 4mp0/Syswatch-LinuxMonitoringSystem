/** Snapshot of host and application details returned by the Rust backend. */
export interface AppInfo {
  name: string;
  version: string;
  tauriVersion: string;
  hostname: string;
  osName: string;
  kernelVersion: string;
  architecture: string;
  uptimeSeconds: number;
  backendStartedAtUnix: number;
  logDirectory: string | null;
}

export type HealthLevel = "ok" | "degraded" | "unhealthy";

/** Result of the backend health command. */
export interface HealthStatus {
  status: HealthLevel;
  backendUptimeSeconds: number;
}

/** Structured error payload emitted by backend commands. */
export interface BackendErrorShape {
  code: string;
  message: string;
}
