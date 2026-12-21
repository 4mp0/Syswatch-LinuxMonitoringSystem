// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NAVIGATION, milestoneLabel } from "./app/navigation";
import type {
  AppInfo,
  DisksSnapshot,
  HealthStatus,
  MetricsHistory,
  ProcessesSnapshot,
  SystemMetrics,
} from "./types";

const getAppInfo = vi.fn<() => Promise<AppInfo>>();
const getHealth = vi.fn<() => Promise<HealthStatus>>();
const getSystemMetrics = vi.fn<() => Promise<SystemMetrics | null>>();
const getMetricsHistory = vi.fn<() => Promise<MetricsHistory>>();
const getProcesses = vi.fn<() => Promise<ProcessesSnapshot>>();
const refreshDisks = vi.fn<() => Promise<DisksSnapshot>>();
const listen = vi.fn();
const unlisten = vi.fn();

vi.mock("./services/backend", () => ({
  getAppInfo: () => getAppInfo(),
  getHealth: () => getHealth(),
  getSystemMetrics: () => getSystemMetrics(),
  getMetricsHistory: () => getMetricsHistory(),
  getProcesses: () => getProcesses(),
  refreshDisks: () => refreshDisks(),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: (...args: unknown[]) => listen(...args),
}));

import App from "./App";
import { initialAppState, useAppStore } from "./stores/useAppStore";
import { initialSystemState, useSystemStore } from "./stores/useSystemStore";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sampleInfo: AppInfo = {
  name: "SysWatch",
  version: "0.1.0",
  tauriVersion: "2.13.1",
  hostname: "workstation",
  osName: "Arch Linux",
  kernelVersion: "6.18.0-arch",
  architecture: "x86_64",
  uptimeSeconds: 3_725,
  backendStartedAtUnix: 1_700_000_000,
  logDirectory: "/home/user/.local/state/syswatch/logs",
};

const sampleHealth: HealthStatus = { status: "ok", backendUptimeSeconds: 42 };

const sampleMetrics: SystemMetrics = {
  cpu: {
    model: "AMD Ryzen 7 5800X 8-Core Processor",
    vendor: "AuthenticAMD",
    logicalCores: 4,
    physicalCores: 2,
    frequencyMhz: 3_800,
    usagePercent: 12.5,
    perCorePercent: [5, 10, 15, 20],
    loadAverage: { one: 0.42, five: 0.36, fifteen: 0.28 },
    timestampMs: 1_700_000_000_000,
  },
  memory: {
    totalBytes: 16 * 1024 ** 3,
    usedBytes: 8 * 1024 ** 3,
    availableBytes: 8 * 1024 ** 3,
    freeBytes: 4 * 1024 ** 3,
    cachedBytes: 2 * 1024 ** 3,
    usedPercent: 50,
    swapTotalBytes: 2 * 1024 ** 3,
    swapUsedBytes: 512 * 1024 ** 2,
    swapFreeBytes: 1_536 * 1024 ** 2,
    swapUsedPercent: 25,
    timestampMs: 1_700_000_000_000,
  },
  disks: {
    disks: [
      {
        name: "/dev/nvme0n1p2",
        mountPoint: "/",
        fileSystem: "ext4",
        kind: "SSD",
        totalBytes: 500 * 1024 ** 3,
        usedBytes: 200 * 1024 ** 3,
        availableBytes: 300 * 1024 ** 3,
        usagePercent: 40,
        isRemovable: false,
        isReadOnly: false,
        readBytesPerSecond: 1_024,
        writeBytesPerSecond: 2_048,
        totalReadBytes: 10_000_000,
        totalWrittenBytes: 20_000_000,
      },
    ],
    timestampMs: 1_700_000_000_000,
  },
};

const sampleHistory: MetricsHistory = {
  cpuUsage: [{ timestampMs: 1_699_999_999_000, value: 10 }],
  memoryUsedPercent: [{ timestampMs: 1_699_999_999_000, value: 49 }],
};

const sampleProcesses: ProcessesSnapshot = {
  processes: [
    {
      pid: 1234,
      name: "syswatch",
      cpuUsagePercent: 3.5,
      memoryBytes: 64 * 1024 ** 2,
      memoryPercent: 0.4,
      virtualMemoryBytes: 256 * 1024 ** 2,
      status: "Running",
      parentPid: 1,
      parentName: "systemd",
      runTimeSeconds: 90,
    },
  ],
  totalCount: 1,
  timestampMs: 1_700_000_000_000,
};

let container: HTMLDivElement;
let root: Root | null = null;

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

async function renderApp() {
  container = document.createElement("div");
  document.body.appendChild(container);
  await act(async () => {
    root = createRoot(container);
    root.render(<App />);
  });
  await flush();
}

function findButton(label: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll("button")).find((candidate) =>
    candidate.textContent?.includes(label),
  );
}

async function clickButton(label: string) {
  const button = findButton(label);
  expect(button, `button containing "${label}"`).toBeDefined();
  await act(async () => {
    button?.click();
  });
  await flush();
}

function findStatus(contains: string): Element | undefined {
  return Array.from(container.querySelectorAll('[role="status"]')).find((node) =>
    node.textContent?.includes(contains),
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  useAppStore.setState(initialAppState);
  useSystemStore.setState(initialSystemState);
  getAppInfo.mockResolvedValue(sampleInfo);
  getHealth.mockResolvedValue(sampleHealth);
  getSystemMetrics.mockResolvedValue(sampleMetrics);
  getMetricsHistory.mockResolvedValue(sampleHistory);
  getProcesses.mockResolvedValue(sampleProcesses);
  refreshDisks.mockResolvedValue(sampleMetrics.disks);
  listen.mockResolvedValue(unlisten);
});

afterEach(async () => {
  if (root) {
    await act(async () => {
      root?.unmount();
    });
    root = null;
  }
  container?.remove();
  document.title = "";
  document.body.innerHTML = "";
});

describe("App shell", () => {
  it("renders the sidebar navigation and loading state on first paint", async () => {
    getAppInfo.mockImplementation(() => new Promise<AppInfo>(() => {}));
    getHealth.mockImplementation(() => new Promise<HealthStatus>(() => {}));

    await renderApp();

    expect(container.textContent).toContain("SYSWATCH");
    expect(container.textContent).toContain("Overview");
    expect(container.textContent).toContain("Diagnostics");
    expect(container.textContent).toContain("Connecting…");
    expect(findStatus("Loading…")).toBeDefined();
    expect(container.querySelector('a[href="#main-content"]')).not.toBeNull();
  });

  it("renders the Overview dashboard with live metrics after bootstrap", async () => {
    await renderApp();

    const text = container.textContent ?? "";
    expect(text).toContain("workstation");
    expect(text).toContain("Arch Linux");
    expect(text).toContain("6.18.0-arch");
    expect(text).toContain("1h 2m");
    expect(text).toContain("Backend online");
    expect(text).toContain("CPU utilisation");
    expect(text).toContain("12.5%");
    expect(text).toContain("50.0%");
    expect(text).toContain("40.0%");
    expect(text).toContain("CPU temperature");
    expect(text).toContain("planned for Milestone 7 — Hardware & Optimization");
    expect(getAppInfo).toHaveBeenCalledTimes(1);
    expect(getSystemMetrics).toHaveBeenCalledTimes(1);
    expect(getMetricsHistory).toHaveBeenCalledTimes(1);
    expect(listen).toHaveBeenCalledWith("system-metrics", expect.any(Function));
  });

  it("updates the dashboard when a system-metrics event arrives and unsubscribes on unmount", async () => {
    await renderApp();

    const handler = listen.mock.calls[0]?.[1] as ((event: { payload: SystemMetrics }) => void) | undefined;
    expect(handler).toBeTypeOf("function");

    await act(async () => {
      handler?.({
        payload: {
          ...sampleMetrics,
          cpu: { ...sampleMetrics.cpu, usagePercent: 73.5, timestampMs: 1_700_000_001_000 },
        },
      });
    });

    expect(container.textContent).toContain("73.5%");
    expect(useSystemStore.getState().history.cpuUsage.at(-1)?.value).toBe(73.5);

    await act(async () => {
      root?.unmount();
    });
    root = null;
    expect(unlisten).toHaveBeenCalled();
  });

  it("navigates to the About page through the sidebar", async () => {
    await renderApp();

    await clickButton("About");

    const text = container.textContent ?? "";
    expect(text).toContain("About SysWatch");
    expect(text).toContain("Tauri runtime");
    expect(text).toContain("2.13.1");
    expect(text).toContain("Milestone 2 — System Monitoring");
    expect(text).toContain("/home/user/.local/state/syswatch/logs");
    expect(text).toContain("Backend online");
    expect(container.querySelector('button[aria-current="page"]')?.textContent).toContain("About");
  });

  it("keeps the window title in sync and focuses the heading on navigation", async () => {
    await renderApp();
    expect(document.title).toBe("Overview — SysWatch");

    await clickButton("About");

    expect(document.title).toBe("About — SysWatch");
    expect(document.activeElement?.id).toBe("page-title");
    expect(document.activeElement?.textContent).toBe("About");

    await clickButton("Traffic");
    expect(document.title).toBe("Traffic — SysWatch");
    expect(document.activeElement?.textContent).toBe("Traffic");
  });

  it("renders the CPU, Memory, Storage and Processes pages from live data", async () => {
    await renderApp();

    await clickButton("CPU");
    expect(container.querySelector("h1")?.textContent).toBe("CPU");
    expect(container.textContent).toContain("AMD Ryzen 7 5800X 8-Core Processor");
    expect(container.textContent).toContain("Core 3");
    expect(container.textContent).toContain("Load average");

    await clickButton("Memory");
    expect(container.querySelector("h1")?.textContent).toBe("Memory");
    expect(container.textContent).toContain("Physical memory");
    expect(container.textContent).toContain("Page cache reported by /proc/meminfo");
    await flush();

    await clickButton("Storage");
    expect(container.querySelector("h1")?.textContent).toBe("Storage");
    expect(container.textContent).toContain("/dev/nvme0n1p2");
    expect(container.textContent).toContain("Mounted filesystems");

    await clickButton("Processes");
    expect(container.querySelector("h1")?.textContent).toBe("Processes");
    expect(container.textContent).toContain("syswatch");
    expect(container.textContent).toContain("systemd (1)");
    expect(getProcesses).toHaveBeenCalled();
  });

  it("shows a live-feed error on Overview and recovers when retried", async () => {
    getSystemMetrics.mockRejectedValueOnce({
      code: "monitoring_error",
      message: "collector crashed",
    });

    await renderApp();

    let text = container.textContent ?? "";
    expect(text).toContain("Live metrics unavailable");
    expect(text).toContain("collector crashed");

    await clickButton("Retry");

    text = container.textContent ?? "";
    expect(text).not.toContain("collector crashed");
    expect(text).toContain("12.5%");
    expect(getSystemMetrics).toHaveBeenCalledTimes(2);
  });

  it("renders a planned-module page with its milestone and can return to Overview", async () => {
    await renderApp();

    await clickButton("Traffic");

    let text = container.textContent ?? "";
    expect(text).toContain("Real-time upload and download throughput");
    expect(text).toContain("Milestone 3 — Network Monitoring");
    expect(text).toContain("Back to Overview");

    await clickButton("Back to Overview");

    text = container.textContent ?? "";
    expect(text).toContain("System overview");
    expect(container.querySelector('h1')?.textContent).toBe("Overview");
    expect(document.activeElement?.textContent).toBe("Overview");
  });

  it("renders every unavailable route with its milestone placeholder", async () => {
    await renderApp();
    const unavailable = NAVIGATION.flatMap((section) => section.items).filter((item) => !item.available);

    for (const item of unavailable) {
      await clickButton(item.label);
      const text = container.textContent ?? "";
      expect(text, item.id).toContain(item.summary);
      expect(text, item.id).toContain(`Planned for ${milestoneLabel(item.milestone)}`);
      expect(container.querySelector('button[aria-current="page"]')?.textContent, item.id).toContain(
        item.label,
      );
    }

    expect(unavailable).toHaveLength(14);
    await clickButton("Back to Overview");
    expect(container.textContent).toContain("System overview");
  });

  it("shows an error banner when the backend fails and recovers on retry", async () => {
    getAppInfo.mockRejectedValueOnce({
      code: "system_info_error",
      message: "failed to read system information: cannot read /proc/uptime",
    });

    await renderApp();

    let text = container.textContent ?? "";
    expect(text).toContain("Backend error");
    expect(text).toContain("cannot read /proc/uptime");
    expect(text).toContain("Backend unreachable");

    await clickButton("Retry");

    text = container.textContent ?? "";
    expect(text).toContain("System overview");
    expect(text).toContain("Backend online");
    expect(text).not.toContain("Backend error");
  });

  it("surfaces a health-check failure and recovers on retry", async () => {
    getHealth.mockRejectedValueOnce({ code: "health_error", message: "health probe failed" });

    await renderApp();

    let text = container.textContent ?? "";
    expect(text).toContain("Backend error");
    expect(text).toContain("health probe failed");

    await clickButton("Retry");

    text = container.textContent ?? "";
    expect(text).toContain("Backend online");
    expect(text).not.toContain("health probe failed");
  });

  it("surfaces a degraded backend health state", async () => {
    getHealth.mockResolvedValue({ status: "degraded", backendUptimeSeconds: 5 });

    await renderApp();

    expect(container.textContent).toContain("Backend degraded");
    expect(container.textContent).not.toContain("Backend unhealthy");
  });

  it("renders unhealthy health distinctly from degraded", async () => {
    getHealth.mockResolvedValue({ status: "unhealthy", backendUptimeSeconds: 5 });

    await renderApp();

    const pill = findStatus("Backend unhealthy") ?? container.querySelector(".text-rose-300");
    expect(container.textContent).toContain("Backend unhealthy");
    expect(pill).toBeDefined();
  });

  it("shows that file logging is disabled when the backend reports no log directory", async () => {
    getAppInfo.mockResolvedValue({ ...sampleInfo, logDirectory: null });

    await renderApp();
    await clickButton("About");

    expect(container.textContent).toContain("File logging disabled");
  });
});
