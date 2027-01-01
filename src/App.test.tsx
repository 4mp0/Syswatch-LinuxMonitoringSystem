// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NAVIGATION } from "./app/navigation";
import type {
  AppInfo,
  AppSettings,
  DisksSnapshot,
  GuardianSettings,
  GuardianStatus,
  HealthStatus,
  MetricsHistory,
  NetworkHistory,
  NetworkSnapshot,
  ProcessesSnapshot,
  SystemMetrics,
} from "./types";

const getAppInfo = vi.fn<() => Promise<AppInfo>>();
const getHealth = vi.fn<() => Promise<HealthStatus>>();
const getSystemMetrics = vi.fn<() => Promise<SystemMetrics | null>>();
const getMetricsHistory = vi.fn<() => Promise<MetricsHistory>>();
const getProcesses = vi.fn<() => Promise<ProcessesSnapshot>>();
const refreshDisks = vi.fn<() => Promise<DisksSnapshot>>();
const getNetworkMetrics = vi.fn<() => Promise<NetworkSnapshot | null>>();
const getNetworkHistory = vi.fn<() => Promise<NetworkHistory>>();
const getSensors = vi.fn().mockResolvedValue([]);
const getAlerts = vi.fn().mockResolvedValue([]);
const getAnalyticsHistory = vi.fn().mockResolvedValue([]);
const acknowledgeAlert = vi.fn().mockResolvedValue(true);
const getAnalyticsSettings = vi.fn().mockResolvedValue({
  collectionIntervalSecs: 1,
  retentionDays: 7,
  cpuWarningPercent: 80,
  cpuCriticalPercent: 95,
  memoryWarningPercent: 85,
  memoryCriticalPercent: 95,
  logLevel: "info",
});
const saveAnalyticsSettings = vi.fn((settings: AppSettings) => Promise.resolve(settings));
const getGuardianStatus = vi.fn<() => Promise<GuardianStatus>>();
const getGuardianSettings = vi.fn<() => Promise<GuardianSettings>>();
const saveGuardianSettings = vi.fn((settings: GuardianSettings) => Promise.resolve(settings));
const previewGuardianVoice = vi.fn((_settings: GuardianSettings) => Promise.resolve("espeak-ng"));
const stopGuardianCulprit = vi.fn((_pid: number, _expectedName: string) => Promise.resolve(true));
const listen = vi.fn();
const unlisten = vi.fn();

vi.mock("./services/backend", () => ({
  getAppInfo: () => getAppInfo(),
  getHealth: () => getHealth(),
  getSystemMetrics: () => getSystemMetrics(),
  getMetricsHistory: () => getMetricsHistory(),
  getProcesses: () => getProcesses(),
  refreshDisks: () => refreshDisks(),
  getNetworkMetrics: () => getNetworkMetrics(),
  getNetworkHistory: () => getNetworkHistory(),
  getSensors: () => getSensors(),
  getAlerts: () => getAlerts(),
  getAnalyticsHistory: (hours: number) => getAnalyticsHistory(hours),
  acknowledgeAlert: (id: number) => acknowledgeAlert(id),
  getAnalyticsSettings: () => getAnalyticsSettings(),
  saveAnalyticsSettings: (settings: AppSettings) => saveAnalyticsSettings(settings),
  getGuardianStatus: () => getGuardianStatus(),
  getGuardianSettings: () => getGuardianSettings(),
  saveGuardianSettings: (settings: GuardianSettings) => saveGuardianSettings(settings),
  previewGuardianVoice: (settings: GuardianSettings) => previewGuardianVoice(settings),
  stopGuardianCulprit: (pid: number, expectedName: string) => stopGuardianCulprit(pid, expectedName),
}));

vi.mock("@tauri-apps/api/event", () => ({
  listen: (...args: unknown[]) => listen(...args),
}));

import App from "./App";
import { initialAppState, useAppStore } from "./stores/useAppStore";
import { initialNetworkState, useNetworkStore } from "./stores/useNetworkStore";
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

const GiB = 1024 ** 3;

const sampleNetwork: NetworkSnapshot = {
  interfaces: [
    {
      name: "wlan0",
      kind: "Wireless",
      operState: "up",
      isUp: true,
      isLoopback: false,
      macAddress: "48:5f:99:47:22:67",
      ipv4Addresses: ["192.168.1.42/24"],
      ipv6Addresses: ["fe80::1/64"],
      mtu: 1500,
      speedMbps: null,
      rxBytes: 2 * GiB,
      txBytes: GiB,
      rxPackets: 1_200_000,
      txPackets: 800_000,
      rxErrors: 0,
      txErrors: 0,
      rxDropped: 0,
      txDropped: 2,
      rxBytesPerSecond: 10_240,
      txBytesPerSecond: 2_048,
    },
    {
      name: "enp3s0f0",
      kind: "Ethernet",
      operState: "down",
      isUp: false,
      isLoopback: false,
      macAddress: "e8:6a:64:54:0e:4d",
      ipv4Addresses: [],
      ipv6Addresses: [],
      mtu: 1500,
      speedMbps: 1000,
      rxBytes: 0,
      txBytes: 0,
      rxPackets: 0,
      txPackets: 0,
      rxErrors: 0,
      txErrors: 0,
      rxDropped: 0,
      txDropped: 0,
      rxBytesPerSecond: 0,
      txBytesPerSecond: 0,
    },
    {
      name: "lo",
      kind: "Loopback",
      operState: "unknown",
      isUp: true,
      isLoopback: true,
      macAddress: null,
      ipv4Addresses: ["127.0.0.1/8"],
      ipv6Addresses: ["::1/128"],
      mtu: 65536,
      speedMbps: null,
      rxBytes: 500_000,
      txBytes: 500_000,
      rxPackets: 4_000,
      txPackets: 4_000,
      rxErrors: 0,
      txErrors: 0,
      rxDropped: 0,
      txDropped: 0,
      rxBytesPerSecond: 0,
      txBytesPerSecond: 0,
    },
  ],
  totals: {
    rxBytes: 2 * GiB,
    txBytes: GiB,
    rxPackets: 1_200_000,
    txPackets: 800_000,
    rxErrors: 0,
    txErrors: 0,
    rxDropped: 0,
    txDropped: 2,
    rxBytesPerSecond: 10_240,
    txBytesPerSecond: 2_048,
  },
  primaryInterface: "wlan0",
  timestampMs: 1_700_000_000_000,
};

const sampleNetworkHistory: NetworkHistory = {
  downloadBytesPerSecond: [{ timestampMs: 1_699_999_999_000, value: 1_024 }],
  uploadBytesPerSecond: [{ timestampMs: 1_699_999_999_000, value: 512 }],
};

const sampleGuardianSettings: GuardianSettings = {
  enabled: true,
  ttsEnabled: false,
  warningPercent: 85,
  criticalPercent: 95,
  cooldownSecs: 300,
  voiceCommand: "",
};

const sampleGuardianStatus: GuardianStatus = {
  enabled: true,
  ttsEnabled: true,
  ttsAvailable: true,
  ttsEngine: "espeak-ng",
  voiceCommand: "",
  severity: "warning",
  memoryUsedPercent: 88.5,
  memoryUsedBytes: 14 * GiB,
  memoryTotalBytes: 16 * GiB,
  warningPercent: 85,
  criticalPercent: 95,
  cooldownSecs: 300,
  culprits: [
    {
      pid: 4321,
      name: "node",
      memoryBytes: 1536 * 1024 ** 2,
      memoryPercent: 9.4,
      category: "dev-server",
      ports: [3000],
      canStop: true,
    },
  ],
  lastSpokenAtMs: 1_700_000_000_000,
  lastMessage: "Memory warning. Memory usage is 89 percent.",
  lastError: null,
  updatedAtMs: 1_700_000_000_000,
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
  const expectedRoute = useAppStore.getState().route;
  await vi.waitFor(async () => {
    await act(async () => {
      await Promise.resolve();
    });
    expect(container.querySelector(`[data-route-ready="${expectedRoute}"]`)).not.toBeNull();
  }, { timeout: 5_000 });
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
  useNetworkStore.setState({
    ...initialNetworkState,
    history: { downloadBytesPerSecond: [], uploadBytesPerSecond: [] },
  });
  getAppInfo.mockResolvedValue(sampleInfo);
  getHealth.mockResolvedValue(sampleHealth);
  getSystemMetrics.mockResolvedValue(sampleMetrics);
  getMetricsHistory.mockResolvedValue(sampleHistory);
  getProcesses.mockResolvedValue(sampleProcesses);
  refreshDisks.mockResolvedValue(sampleMetrics.disks);
  getNetworkMetrics.mockResolvedValue(sampleNetwork);
  getNetworkHistory.mockResolvedValue(sampleNetworkHistory);
  getSensors.mockResolvedValue([]);
  getAlerts.mockResolvedValue([]);
  getAnalyticsHistory.mockResolvedValue([]);
  acknowledgeAlert.mockResolvedValue(true);
  getAnalyticsSettings.mockResolvedValue({
    collectionIntervalSecs: 1,
    retentionDays: 7,
    cpuWarningPercent: 80,
    cpuCriticalPercent: 95,
    memoryWarningPercent: 85,
    memoryCriticalPercent: 95,
    logLevel: "info",
  });
  saveAnalyticsSettings.mockImplementation((settings) => Promise.resolve(settings));
  getGuardianStatus.mockResolvedValue(sampleGuardianStatus);
  getGuardianSettings.mockResolvedValue(sampleGuardianSettings);
  saveGuardianSettings.mockImplementation((settings) => Promise.resolve(settings));
  previewGuardianVoice.mockResolvedValue("espeak-ng");
  stopGuardianCulprit.mockResolvedValue(true);
  listen.mockResolvedValue(unlisten);
});

afterEach(async () => {
  vi.restoreAllMocks();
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
    expect(text).toContain("Download");
    expect(text).toContain("10.0 KiB/s");
    expect(text).toContain("Upload");
    expect(text).toContain("2.0 KiB/s");
    expect(text).toContain("Active interface");
    expect(text).toContain("wlan0");
    expect(text).toContain("Up · 192.168.1.42/24");
    expect(text).toContain("2.0 GiB received · 1,200,000 packets");

    const main = container.querySelector("main#main-content");
    expect(main?.className).toContain("min-w-0");

    const metricsSection = container.querySelector('[aria-label="Resource and network metrics"]');
    const metricsGrid = metricsSection?.querySelector(":scope > div:last-child");
    expect(metricsGrid?.className).toContain("grid-cols-1");
    expect(metricsGrid?.className).toContain("@md:grid-cols-2");
    expect(metricsGrid?.className).toContain("@3xl:grid-cols-4");
    expect(metricsGrid?.children).toHaveLength(7);

    expect(getAppInfo).toHaveBeenCalledTimes(1);
    expect(getSystemMetrics).toHaveBeenCalledTimes(1);
    expect(getMetricsHistory).toHaveBeenCalledTimes(1);
    expect(getNetworkMetrics).toHaveBeenCalledTimes(1);
    expect(getNetworkHistory).toHaveBeenCalledTimes(1);
    expect(listen).toHaveBeenCalledWith("system-metrics", expect.any(Function));
    expect(listen).toHaveBeenCalledWith("network-metrics", expect.any(Function));
  });

  it("updates the dashboard when a system-metrics event arrives and unsubscribes on unmount", async () => {
    await renderApp();

    const systemCall = listen.mock.calls.find(([event]) => event === "system-metrics");
    const handler = systemCall?.[1] as ((event: { payload: SystemMetrics }) => void) | undefined;
    expect(handler).toBeTypeOf("function");

    const networkCall = listen.mock.calls.find(([event]) => event === "network-metrics");
    const networkHandler = networkCall?.[1] as
      | ((event: { payload: NetworkSnapshot }) => void)
      | undefined;
    expect(networkHandler).toBeTypeOf("function");

    await act(async () => {
      handler?.({
        payload: {
          ...sampleMetrics,
          cpu: { ...sampleMetrics.cpu, usagePercent: 73.5, timestampMs: 1_700_000_001_000 },
        },
      });
      networkHandler?.({
        payload: {
          ...sampleNetwork,
          totals: {
            ...sampleNetwork.totals,
            rxBytesPerSecond: 2_097_152,
            txBytesPerSecond: 1_048_576,
          },
          timestampMs: 1_700_000_001_000,
        },
      });
    });

    expect(container.textContent).toContain("73.5%");
    expect(useSystemStore.getState().history.cpuUsage.at(-1)?.value).toBe(73.5);
    expect(container.textContent).toContain("2.0 MiB/s");
    expect(container.textContent).toContain("1.0 MiB/s");
    expect(useNetworkStore.getState().history.downloadBytesPerSecond.at(-1)?.value).toBe(2_097_152);
    expect(useNetworkStore.getState().history.uploadBytesPerSecond.at(-1)?.value).toBe(1_048_576);

    await act(async () => {
      root?.unmount();
    });
    root = null;
    expect(unlisten).toHaveBeenCalledTimes(2);
  });

  it("focuses the heading after an unloaded lazy page renders", async () => {
    await renderApp();

    const originalFocus = HTMLElement.prototype.focus;
    let routeReadyWhenFocused: string | null = null;
    const focus = vi.spyOn(HTMLElement.prototype, "focus").mockImplementation(function (
      this: HTMLElement,
      options?: FocusOptions,
    ) {
      routeReadyWhenFocused = container
        .querySelector("[data-route-ready]")
        ?.getAttribute("data-route-ready") ?? null;
      originalFocus.call(this, options);
    });

    await clickButton("Sensors");

    expect(routeReadyWhenFocused).toBe("system.sensors");
    expect(document.activeElement?.id).toBe("page-title");
    expect(document.activeElement?.textContent).toBe("Sensors");
    focus.mockRestore();
  });

  it("navigates to the About page through the sidebar", async () => {
    await renderApp();

    await clickButton("About");

    const text = container.textContent ?? "";
    expect(text).toContain("About SysWatch");
    expect(text).toContain("Tauri runtime");
    expect(text).toContain("2.13.1");
    expect(text).toContain("Milestone 3 — Network Monitoring");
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

  it("renders the Interfaces and Traffic pages from live network data", async () => {
    await renderApp();

    await clickButton("Interfaces");
    expect(container.querySelector("h1")?.textContent).toBe("Interfaces");
    let text = container.textContent ?? "";
    expect(text).toContain("3 interfaces detected");
    expect(text).toContain("wlan0");
    expect(text).toContain("Wireless");
    expect(text).toContain("48:5f:99:47:22:67");
    expect(text).toContain("192.168.1.42/24");
    expect(text).toContain("fe80::1/64");
    expect(text).toContain("enp3s0f0");
    expect(text).toContain("1 Gb/s");
    expect(text).toContain("Loopback");
    expect(text).toContain("65536 bytes");
    expect(text).toContain("10.0 KiB/s");
    expect(text).toContain("2.0 KiB/s");

    await clickButton("Traffic");
    expect(container.querySelector("h1")?.textContent).toBe("Traffic");
    text = container.textContent ?? "";
    expect(text).toContain("Aggregate across non-loopback interfaces · primary wlan0");
    expect(text).toContain("Traffic history");
    expect(text).toContain("Last 2 minutes · 1 s samples");
    expect(text).toContain("Active interface");
    expect(text).toContain("Packet statistics");
    expect(text).toContain("1,200,000 packets");
    expect(text).toContain("Per-interface traffic");
    expect(text).toContain("Rates update every second");
  });

  it("shows a live-feed error for network metrics on Overview and recovers when retried", async () => {
    getNetworkMetrics.mockRejectedValueOnce({
      code: "network_error",
      message: "network monitoring failed: cannot read /proc/net/dev",
    });

    await renderApp();

    let text = container.textContent ?? "";
    expect(text).toContain("network monitoring failed: cannot read /proc/net/dev");
    expect(text).toContain("Network metrics unavailable");
    expect(text).toContain("12.5%");

    await clickButton("Retry");

    text = container.textContent ?? "";
    expect(text).not.toContain("cannot read /proc/net/dev");
    expect(text).toContain("10.0 KiB/s");
    expect(text).toContain("wlan0");
    expect(getNetworkMetrics).toHaveBeenCalledTimes(2);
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

  it("renders a persisted alerts page and acknowledges an alert", async () => {
    getAlerts.mockResolvedValueOnce([{
      id: 7,
      title: "High CPU",
      severity: "warning",
      message: "CPU exceeded threshold.",
      timestampMs: 1_700_000_000_000,
      acknowledged: false,
    }]);
    await renderApp();
    await clickButton("Alerts");
    expect(container.textContent).toContain("Stored health alerts");
    expect(container.textContent).toContain("High CPU");
    await clickButton("Acknowledge");
    expect(acknowledgeAlert).toHaveBeenCalledWith(7);
    expect(Array.from(container.querySelectorAll("button")).some((button) => button.textContent?.includes("Acknowledge"))).toBe(false);
  });

  it("routes every implemented feature instead of showing milestone placeholders", async () => {
    await renderApp();
    const unavailable = NAVIGATION.flatMap((section) => section.items).filter((item) => !item.available);
    expect(unavailable).toHaveLength(0);

    await clickButton("Settings");
    expect(container.textContent).toContain("Application Settings");
    expect(container.textContent).toContain("Collection & Retention");
    expect(container.textContent).toContain("RAM Guardian & Voice");
    await clickButton("Alerts");
    expect(container.textContent).toContain("System Alerts");
  });

  it("saves RAM Guardian settings and previews the configured voice", async () => {
    await renderApp();
    await clickButton("Settings");

    const ttsToggle = container.querySelector<HTMLInputElement>("#guardian-tts-enabled");
    expect(ttsToggle).not.toBeNull();
    await act(async () => {
      ttsToggle?.click();
    });
    expect(ttsToggle?.checked).toBe(true);

    await clickButton("Test voice");
    expect(previewGuardianVoice).toHaveBeenCalledWith({
      ...sampleGuardianSettings,
      ttsEnabled: true,
    });
    expect(container.textContent).toContain("Voice test sent via espeak-ng.");

    await clickButton("Save RAM Guardian Settings");
    expect(saveGuardianSettings).toHaveBeenCalledWith({
      ...sampleGuardianSettings,
      ttsEnabled: true,
    });
    expect(container.textContent).toContain("RAM guardian settings saved successfully.");
  });

  it("renders the RAM Guardian page and confirms before stopping a culprit", async () => {
    await renderApp();
    await clickButton("RAM Guardian");

    expect(container.querySelector("h1")?.textContent).toBe("RAM Guardian");
    let text = container.textContent ?? "";
    expect(text).toContain("88.5%");
    expect(text).toContain("Voice warnings are on via espeak-ng");
    expect(text).toContain("node");
    expect(text).toContain("PID 4321");
    expect(text).toContain("3000");

    await clickButton("Stop server");
    expect(stopGuardianCulprit).not.toHaveBeenCalled();
    await clickButton("Confirm stop");
    expect(stopGuardianCulprit).toHaveBeenCalledWith(4321, "node");
    text = container.textContent ?? "";
    expect(text).toContain("SIGTERM sent to node (PID 4321)");
  });

  it("shows an error banner when the backend fails and recovers on retry", async () => {
    getAppInfo.mockRejectedValueOnce({
      code: "system_info_error",
      message: "failed to read system information: cannot read /proc/uptime",
    });

    await renderApp();

    let text = container.textContent ?? "";
    expect(text).toContain("Unable to load data");
    expect(text).toContain("cannot read /proc/uptime");
    expect(text).toContain("Backend unreachable");

    await clickButton("Retry");

    text = container.textContent ?? "";
    expect(text).toContain("System overview");
    expect(text).toContain("Backend online");
    expect(text).not.toContain("Unable to load data");
  });

  it("surfaces a health-check failure and recovers on retry", async () => {
    getHealth.mockRejectedValueOnce({ code: "health_error", message: "health probe failed" });

    await renderApp();

    let text = container.textContent ?? "";
    expect(text).toContain("Unable to load data");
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
