// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NAVIGATION, milestoneLabel } from "./app/navigation";
import type { AppInfo, HealthStatus } from "./types";

const getAppInfo = vi.fn<() => Promise<AppInfo>>();
const getHealth = vi.fn<() => Promise<HealthStatus>>();

vi.mock("./services/backend", () => ({
  getAppInfo: () => getAppInfo(),
  getHealth: () => getHealth(),
}));

import App from "./App";
import { initialAppState, useAppStore } from "./stores/useAppStore";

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

let container: HTMLDivElement;
let root: Root | null = null;

async function renderApp() {
  container = document.createElement("div");
  document.body.appendChild(container);
  await act(async () => {
    root = createRoot(container);
    root.render(<App />);
  });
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
}

function findStatus(contains: string): Element | undefined {
  return Array.from(container.querySelectorAll('[role="status"]')).find((node) =>
    node.textContent?.includes(contains),
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  useAppStore.setState(initialAppState);
  getAppInfo.mockResolvedValue(sampleInfo);
  getHealth.mockResolvedValue(sampleHealth);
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

  it("renders the Overview dashboard with real backend data after bootstrap", async () => {
    await renderApp();

    const text = container.textContent ?? "";
    expect(text).toContain("workstation");
    expect(text).toContain("Arch Linux");
    expect(text).toContain("6.18.0-arch");
    expect(text).toContain("1h 2m");
    expect(text).toContain("Backend online");
    expect(text).toContain("CPU utilisation");
    expect(text).toContain("not yet collected");
    expect(text).toContain("planned for Milestone 2 — System Monitoring");
    expect(getAppInfo).toHaveBeenCalledTimes(1);
  });

  it("navigates to the About page through the sidebar", async () => {
    await renderApp();

    await clickButton("About");

    const text = container.textContent ?? "";
    expect(text).toContain("About SysWatch");
    expect(text).toContain("Tauri runtime");
    expect(text).toContain("2.13.1");
    expect(text).toContain("Milestone 1 — Desktop Foundation");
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

    expect(unavailable).toHaveLength(18);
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
