import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppInfo, GuardianSettings, HealthStatus } from "../types";

const invoke = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invoke(...args),
}));

import {
  getAnalyticsHistory,
  getAnalyticsSettings,
  getAlerts,
  acknowledgeAlert,
  saveAnalyticsSettings,
  getGuardianStatus,
  getGuardianSettings,
  saveGuardianSettings,
  previewGuardianVoice,
  stopGuardianCulprit,
  getAppInfo,
  getHealth,
  getMetricsHistory,
  getNetworkHistory,
  getNetworkMetrics,
  getProcesses,
  getSystemMetrics,
  refreshDisks,
} from "./backend";
import { BackendError } from "./errors";

const sampleInfo: AppInfo = {
  name: "SysWatch",
  version: "0.1.0",
  tauriVersion: "2.13.1",
  hostname: "workstation",
  osName: "Arch Linux",
  kernelVersion: "6.18.0-arch",
  architecture: "x86_64",
  uptimeSeconds: 3_600,
  backendStartedAtUnix: 1_700_000_000,
  logDirectory: "/home/user/.local/state/syswatch/logs",
};

const sampleHealth: HealthStatus = { status: "ok", backendUptimeSeconds: 12 };

beforeEach(() => {
  vi.resetAllMocks();
});

describe("backend IPC wrapper", () => {
  it("invokes get_app_info and returns the payload", async () => {
    invoke.mockResolvedValue(sampleInfo);

    await expect(getAppInfo()).resolves.toEqual(sampleInfo);
    expect(invoke).toHaveBeenCalledWith("get_app_info", undefined);
  });

  it("invokes get_health and returns the payload", async () => {
    invoke.mockResolvedValue(sampleHealth);

    await expect(getHealth()).resolves.toEqual(sampleHealth);
    expect(invoke).toHaveBeenCalledWith("get_health", undefined);
  });

  it("wraps structured invoke failures in BackendError", async () => {
    invoke.mockRejectedValue({ code: "system_info_error", message: "cannot read /proc/uptime" });

    const error = await getAppInfo().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(BackendError);
    expect(error).toMatchObject({
      code: "system_info_error",
      message: "cannot read /proc/uptime",
    });
  });

  it("wraps unexpected invoke failures in BackendError", async () => {
    invoke.mockRejectedValue(new Error("ipc channel closed"));

    await expect(getHealth()).rejects.toMatchObject({
      code: "unexpected_error",
      message: "ipc channel closed",
    });
  });

  it("invokes the system monitoring commands with their expected names", async () => {
    invoke.mockResolvedValueOnce(null);
    await expect(getSystemMetrics()).resolves.toBeNull();
    expect(invoke).toHaveBeenLastCalledWith("get_system_metrics", undefined);

    invoke.mockResolvedValueOnce({ cpuUsage: [], memoryUsedPercent: [] });
    await expect(getMetricsHistory()).resolves.toEqual({ cpuUsage: [], memoryUsedPercent: [] });
    expect(invoke).toHaveBeenLastCalledWith("get_metrics_history", undefined);

    invoke.mockResolvedValueOnce({ processes: [], totalCount: 0, timestampMs: 1 });
    await expect(getProcesses()).resolves.toEqual({ processes: [], totalCount: 0, timestampMs: 1 });
    expect(invoke).toHaveBeenLastCalledWith("get_processes", undefined);

    invoke.mockResolvedValueOnce({ disks: [], timestampMs: 1 });
    await expect(refreshDisks()).resolves.toEqual({ disks: [], timestampMs: 1 });
    expect(invoke).toHaveBeenLastCalledWith("refresh_disks", undefined);
  });

  it("normalizes monitoring command errors with their structured code", async () => {
    invoke.mockRejectedValue({ code: "monitoring_error", message: "monitor unavailable" });

    await expect(getProcesses()).rejects.toMatchObject({
      code: "monitoring_error",
      message: "monitor unavailable",
    });
  });

  it("invokes the network monitoring commands with their expected names", async () => {
    invoke.mockResolvedValueOnce(null);
    await expect(getNetworkMetrics()).resolves.toBeNull();
    expect(invoke).toHaveBeenLastCalledWith("get_network_metrics", undefined);

    invoke.mockResolvedValueOnce({ downloadBytesPerSecond: [], uploadBytesPerSecond: [] });
    await expect(getNetworkHistory()).resolves.toEqual({
      downloadBytesPerSecond: [],
      uploadBytesPerSecond: [],
    });
    expect(invoke).toHaveBeenLastCalledWith("get_network_history", undefined);
  });

  it("invokes persisted analytics commands with their arguments", async () => {
    const settings = {
      collectionIntervalSecs: 1,
      retentionDays: 7,
      cpuWarningPercent: 80,
      cpuCriticalPercent: 95,
      memoryWarningPercent: 85,
      memoryCriticalPercent: 95,
      logLevel: "info" as const,
    };
    invoke.mockResolvedValueOnce([]);
    await expect(getAnalyticsHistory(24)).resolves.toEqual([]);
    expect(invoke).toHaveBeenLastCalledWith("get_analytics_history", { hours: 24 });

    invoke.mockResolvedValueOnce([]);
    await expect(getAlerts()).resolves.toEqual([]);
    expect(invoke).toHaveBeenLastCalledWith("get_alerts", undefined);

    invoke.mockResolvedValueOnce(true);
    await expect(acknowledgeAlert(12)).resolves.toBe(true);
    expect(invoke).toHaveBeenLastCalledWith("acknowledge_alert_command", { id: 12 });

    invoke.mockResolvedValueOnce(settings);
    await expect(getAnalyticsSettings()).resolves.toEqual(settings);
    expect(invoke).toHaveBeenLastCalledWith("get_analytics_settings", undefined);

    invoke.mockResolvedValueOnce(settings);
    await expect(saveAnalyticsSettings(settings)).resolves.toEqual(settings);
    expect(invoke).toHaveBeenLastCalledWith("save_analytics_settings", { settings });
  });

  it("normalizes network command errors with their structured code", async () => {
    invoke.mockRejectedValue({ code: "network_error", message: "cannot read /proc/net/dev" });

    await expect(getNetworkMetrics()).rejects.toMatchObject({
      code: "network_error",
      message: "cannot read /proc/net/dev",
    });
  });

  it("invokes RAM guardian commands with their expected names and arguments", async () => {
    const settings: GuardianSettings = {
      enabled: true,
      ttsEnabled: false,
      warningPercent: 85,
      criticalPercent: 95,
      cooldownSecs: 300,
      voiceCommand: "",
    };

    invoke.mockResolvedValueOnce({ severity: "ok" });
    await expect(getGuardianStatus()).resolves.toEqual({ severity: "ok" });
    expect(invoke).toHaveBeenLastCalledWith("get_guardian_status", undefined);

    invoke.mockResolvedValueOnce(settings);
    await expect(getGuardianSettings()).resolves.toEqual(settings);
    expect(invoke).toHaveBeenLastCalledWith("get_guardian_settings", undefined);

    invoke.mockResolvedValueOnce(settings);
    await expect(saveGuardianSettings(settings)).resolves.toEqual(settings);
    expect(invoke).toHaveBeenLastCalledWith("save_guardian_settings", { settings });

    invoke.mockResolvedValueOnce("espeak-ng");
    await expect(previewGuardianVoice(settings)).resolves.toBe("espeak-ng");
    expect(invoke).toHaveBeenLastCalledWith("preview_guardian_voice", { settings });

    invoke.mockResolvedValueOnce(true);
    await expect(stopGuardianCulprit(4321, "node")).resolves.toBe(true);
    expect(invoke).toHaveBeenLastCalledWith("stop_guardian_culprit", {
      pid: 4321,
      expectedName: "node",
    });
  });

  it("normalizes guardian command errors with their structured code", async () => {
    invoke.mockRejectedValue({
      code: "guardian_error",
      message: "RAM guardian failed: no speech engine found",
    });

    await expect(previewGuardianVoice({
      enabled: true,
      ttsEnabled: true,
      warningPercent: 85,
      criticalPercent: 95,
      cooldownSecs: 300,
      voiceCommand: "",
    })).rejects.toMatchObject({
      code: "guardian_error",
      message: "RAM guardian failed: no speech engine found",
    });
  });
});
