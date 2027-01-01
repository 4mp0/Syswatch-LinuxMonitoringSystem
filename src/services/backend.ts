import { invoke } from "@tauri-apps/api/core";
import type {
  AppInfo,
  AlertInfo,
  AnalyticsHistoryPoint,
  AppSettings,
  ConnectionInfo,
  DnsResult,
  DisksSnapshot,
  FirewallStatus,
  GuardianSettings,
  GuardianStatus,
  HealthStatus,
  HttpResult,
  ListeningPortInfo,
  MetricsHistory,
  NetworkHistory,
  NetworkSnapshot,
  PingResult,
  ProcessesSnapshot,
  RouteInfo,
  SensorInfo,
  SystemMetrics,
  TcpResult,
  TracepathResult,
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

/** Discovers hardware sensors and temperatures. */
export function getSensors(): Promise<SensorInfo[]> {
  return call<SensorInfo[]>("get_sensors");
}

/** Latest network interfaces, counters and throughput, or `null` before the first sample. */
export function getNetworkMetrics(): Promise<NetworkSnapshot | null> {
  return call<NetworkSnapshot | null>("get_network_metrics");
}

/** In-memory aggregate traffic history (up to 120 one-second samples). */
export function getNetworkHistory(): Promise<NetworkHistory> {
  return call<NetworkHistory>("get_network_history");
}

/** Executes an ICMP ping diagnostic against a target. */
export function pingTarget(target: string, count?: number): Promise<PingResult> {
  return call<PingResult>("ping_target", { target, count });
}

/** Executes a DNS record query against the system resolver. */
export function dnsLookup(query: string, recordType?: string): Promise<DnsResult> {
  return call<DnsResult>("dns_lookup", { query, recordType });
}

/** Tests TCP connectivity against a host and port with a timeout. */
export function tcpTest(host: string, port: number, timeoutSecs?: number): Promise<TcpResult> {
  return call<TcpResult>("tcp_test", { host, port, timeoutSecs });
}

/** Performs an HTTP or HTTPS endpoint check. */
export function httpCheck(url: string, timeoutSecs?: number): Promise<HttpResult> {
  return call<HttpResult>("http_check", { url, timeoutSecs });
}

/** Traces the network route to a target destination. */
export function tracepathTarget(target: string): Promise<TracepathResult> {
  return call<TracepathResult>("tracepath_target", { target });
}

/** Lists active network connections. */
export function listConnections(): Promise<ConnectionInfo[]> {
  return call<ConnectionInfo[]>("list_connections");
}

/** Lists listening network ports and bound services. */
export function listListeningPorts(): Promise<ListeningPortInfo[]> {
  return call<ListeningPortInfo[]>("list_listening_ports");
}

/** Lists the system routing table. */
export function listRoutingTable(): Promise<RouteInfo[]> {
  return call<RouteInfo[]>("list_routing_table");
}

/** Checks firewall / nftables status and ruleset summary. */
export function firewallStatus(): Promise<FirewallStatus> {
  return call<FirewallStatus>("firewall_status");
}

/** Executes a shell command on the host. */
export function executeTerminalCommand(command: string): Promise<string> {
  return call<string>("execute_terminal_command", { command });
}

/** Checks whether OpenCode process is currently active and running. */
export function isOpencodeRunning(): Promise<boolean> {
  return call<boolean>("is_opencode_running");
}

/** Retrieves persisted analytics alerts. */
export function getAlerts(): Promise<AlertInfo[]> {
  return call<AlertInfo[]>("get_alerts");
}

/** Returns persisted CPU and memory history for the requested trailing period. */
export function getAnalyticsHistory(hours = 24): Promise<AnalyticsHistoryPoint[]> {
  return call<AnalyticsHistoryPoint[]>("get_analytics_history", { hours });
}

/** Marks a persisted alert as acknowledged. */
export function acknowledgeAlert(id: number): Promise<boolean> {
  return call<boolean>("acknowledge_alert_command", { id });
}

/** Retrieves persisted analytics configuration. */
export function getAnalyticsSettings(): Promise<AppSettings> {
  return call<AppSettings>("get_analytics_settings");
}

/** Persists validated analytics configuration. */
export function saveAnalyticsSettings(settings: AppSettings): Promise<AppSettings> {
  return call<AppSettings>("save_analytics_settings", { settings });
}

/** Retrieves the latest memory guardian snapshot and detected background culprits. */
export function getGuardianStatus(): Promise<GuardianStatus> {
  return call<GuardianStatus>("get_guardian_status");
}

/** Retrieves persisted RAM guardian and voice warning preferences. */
export function getGuardianSettings(): Promise<GuardianSettings> {
  return call<GuardianSettings>("get_guardian_settings");
}

/** Persists validated RAM guardian preferences. */
export function saveGuardianSettings(settings: GuardianSettings): Promise<GuardianSettings> {
  return call<GuardianSettings>("save_guardian_settings", { settings });
}

/** Speaks a short sample through the configured or auto-detected TTS engine. */
export function previewGuardianVoice(settings: GuardianSettings): Promise<string> {
  return call<string>("preview_guardian_voice", { settings });
}

/** Sends SIGTERM to a recognized user-owned background server after re-verifying its identity. */
export function stopGuardianCulprit(pid: number, expectedName: string): Promise<boolean> {
  return call<boolean>("stop_guardian_culprit", { pid, expectedName });
}
