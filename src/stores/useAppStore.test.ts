import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppInfo, HealthStatus } from "../types";

const getAppInfo = vi.fn<() => Promise<AppInfo>>();
const getHealth = vi.fn<() => Promise<HealthStatus>>();

vi.mock("../services/backend", () => ({
  getAppInfo: () => getAppInfo(),
  getHealth: () => getHealth(),
}));

import { initialAppState, useAppStore } from "./useAppStore";

const sampleInfo: AppInfo = {
  name: "SysWatch",
  version: "0.1.0",
  tauriVersion: "2.13.1",
  hostname: "arch-workstation",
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
  useAppStore.setState(initialAppState);
  getAppInfo.mockResolvedValue(sampleInfo);
  getHealth.mockResolvedValue(sampleHealth);
});

describe("useAppStore", () => {
  it("navigates between routes", () => {
    useAppStore.getState().navigate("about");
    expect(useAppStore.getState().route).toBe("about");
  });

  it("loads app info and health on bootstrap", async () => {
    await useAppStore.getState().bootstrap();

    const state = useAppStore.getState();
    expect(state.status).toBe("ready");
    expect(state.appInfo).toEqual(sampleInfo);
    expect(state.health).toEqual(sampleHealth);
    expect(state.error).toBeNull();
    expect(state.fetchedAt).not.toBeNull();
  });

  it("records structured backend errors without losing the route", async () => {
    getAppInfo.mockRejectedValue({
      code: "system_info_error",
      message: "failed to read system information: /proc/uptime missing",
    });
    useAppStore.getState().navigate("about");

    await useAppStore.getState().bootstrap();

    const state = useAppStore.getState();
    expect(state.status).toBe("error");
    expect(state.error?.code).toBe("system_info_error");
    expect(state.error?.message).toBe(
      "failed to read system information: /proc/uptime missing",
    );
    expect(state.route).toBe("about");
    expect(state.appInfo).toBeNull();
  });

  it("records an error when the health check fails", async () => {
    getHealth.mockRejectedValue({ code: "health_error", message: "health probe failed" });

    await useAppStore.getState().bootstrap();

    const state = useAppStore.getState();
    expect(state.status).toBe("error");
    expect(state.error?.code).toBe("health_error");
    expect(state.appInfo).toBeNull();
  });

  it("clears stale data when a later bootstrap fails", async () => {
    await useAppStore.getState().bootstrap();
    expect(useAppStore.getState().status).toBe("ready");

    getAppInfo.mockRejectedValueOnce(new Error("ipc unavailable"));
    await useAppStore.getState().bootstrap();

    const state = useAppStore.getState();
    expect(state.status).toBe("error");
    expect(state.error?.code).toBe("unexpected_error");
    expect(state.appInfo).toBeNull();
    expect(state.health).toBeNull();
    expect(state.fetchedAt).toBeNull();
  });

  it("ignores bootstrap while a bootstrap is already in flight", async () => {
    let resolveInfo!: (value: AppInfo) => void;
    getAppInfo.mockImplementation(
      () =>
        new Promise<AppInfo>((resolve) => {
          resolveInfo = resolve;
        }),
    );

    const first = useAppStore.getState().bootstrap();
    const second = useAppStore.getState().bootstrap();
    resolveInfo(sampleInfo);
    await Promise.all([first, second]);

    expect(getAppInfo).toHaveBeenCalledTimes(1);
    expect(useAppStore.getState().status).toBe("ready");
  });

  it("can recover from an error on retry", async () => {
    getAppInfo.mockRejectedValueOnce(new Error("ipc unavailable"));
    await useAppStore.getState().bootstrap();
    expect(useAppStore.getState().status).toBe("error");

    await useAppStore.getState().bootstrap();
    expect(useAppStore.getState().status).toBe("ready");
    expect(useAppStore.getState().error).toBeNull();
  });
});
