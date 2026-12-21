import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppInfo, HealthStatus } from "../types";

const invoke = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invoke(...args),
}));

import {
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

  it("normalizes network command errors with their structured code", async () => {
    invoke.mockRejectedValue({ code: "network_error", message: "cannot read /proc/net/dev" });

    await expect(getNetworkMetrics()).rejects.toMatchObject({
      code: "network_error",
      message: "cannot read /proc/net/dev",
    });
  });
});
