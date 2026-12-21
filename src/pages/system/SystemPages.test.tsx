// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DisksSnapshot, ProcessesSnapshot, SystemMetrics } from "../../types";

const getProcesses = vi.fn<() => Promise<ProcessesSnapshot>>();
const refreshDisks = vi.fn<() => Promise<DisksSnapshot>>();

vi.mock("../../services/backend", () => ({
  getProcesses: () => getProcesses(),
  refreshDisks: () => refreshDisks(),
}));

vi.mock("../../components/system/HistoryChart", () => ({
  HistoryChart: ({ data, label }: { data: unknown[]; label: string }) => (
    <div data-testid="history-chart">{`${label}: ${data.length} samples`}</div>
  ),
}));

import { BackendError } from "../../services/errors";
import { initialSystemState, useSystemStore } from "../../stores/useSystemStore";
import { CpuPage } from "./CpuPage";
import { MemoryPage } from "./MemoryPage";
import { ProcessesPage } from "./ProcessesPage";
import { StoragePage } from "./StoragePage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const GiB = 1024 ** 3;
const MiB = 1024 ** 2;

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
    totalBytes: 16 * GiB,
    usedBytes: 8 * GiB,
    availableBytes: 8 * GiB,
    freeBytes: 4 * GiB,
    cachedBytes: 2 * GiB,
    usedPercent: 50,
    swapTotalBytes: 2 * GiB,
    swapUsedBytes: 512 * MiB,
    swapFreeBytes: 1_536 * MiB,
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
        totalBytes: 500 * GiB,
        usedBytes: 200 * GiB,
        availableBytes: 300 * GiB,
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

const sampleProcesses: ProcessesSnapshot = {
  processes: [
    {
      pid: 100,
      name: "syswatch",
      cpuUsagePercent: 3.5,
      memoryBytes: 50 * MiB,
      memoryPercent: 1,
      virtualMemoryBytes: 200 * MiB,
      status: "Sleeping",
      parentPid: null,
      parentName: null,
      runTimeSeconds: 90,
    },
    {
      pid: 200,
      name: "postgres",
      cpuUsagePercent: 20,
      memoryBytes: 100 * MiB,
      memoryPercent: 2,
      virtualMemoryBytes: 500 * MiB,
      status: "Running",
      parentPid: 1,
      parentName: "systemd",
      runTimeSeconds: 3_661,
    },
  ],
  totalCount: 2,
  timestampMs: 1_700_000_000_000,
};

let container: HTMLDivElement;
let root: Root | null = null;

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

async function render(node: ReactNode) {
  container = document.createElement("div");
  document.body.appendChild(container);
  await act(async () => {
    root = createRoot(container);
    root.render(node);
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

beforeEach(() => {
  vi.resetAllMocks();
  useSystemStore.setState(initialSystemState);
  getProcesses.mockResolvedValue(sampleProcesses);
  refreshDisks.mockResolvedValue(sampleMetrics.disks);
});

afterEach(async () => {
  vi.useRealTimers();
  if (root) {
    await act(async () => {
      root?.unmount();
    });
    root = null;
  }
  container?.remove();
  document.body.innerHTML = "";
});

describe("CpuPage", () => {
  it("renders overall, per-core, frequency, load and history data", async () => {
    useSystemStore.setState({
      metrics: sampleMetrics,
      feedStatus: "live",
      history: {
        cpuUsage: [
          { timestampMs: 1_699_999_999_000, value: 10 },
          { timestampMs: 1_700_000_000_000, value: 12.5 },
        ],
        memoryUsedPercent: [],
      },
    });

    await render(<CpuPage />);

    const text = container.textContent ?? "";
    expect(text).toContain("AMD Ryzen 7 5800X 8-Core Processor");
    expect(text).toContain("12.5%");
    expect(text).toContain("AuthenticAMD · 4 logical cores · 2 physical cores");
    expect(text).toContain("3.80 GHz");
    expect(text).toContain("0.42");
    expect(text).toContain("5 min 0.36 · 15 min 0.28");
    expect(text).toContain("Core 0");
    expect(text).toContain("Core 3");
    expect(text).toContain("4 cores");

    const bars = Array.from(container.querySelectorAll('[role="progressbar"]'));
    expect(bars).toHaveLength(4);
    expect(bars[0].getAttribute("aria-label")).toBe("Core 0 utilisation");
    expect(bars[0].getAttribute("aria-valuenow")).toBe("5");
    expect(bars[3].getAttribute("aria-valuenow")).toBe("20");

    expect(container.querySelector('[data-testid="history-chart"]')?.textContent).toBe(
      "CPU utilisation: 2 samples",
    );
  });

  it("handles missing per-core data, physical core count and frequency", async () => {
    useSystemStore.setState({
      metrics: {
        ...sampleMetrics,
        cpu: {
          ...sampleMetrics.cpu,
          logicalCores: 1,
          physicalCores: null,
          frequencyMhz: null,
          perCorePercent: [],
        },
      },
      feedStatus: "live",
    });

    await render(<CpuPage />);

    const text = container.textContent ?? "";
    expect(text).toContain("No per-core data was reported by the kernel.");
    expect(text).toContain("Unavailable on this system");
    expect(text).toContain("Frequency not reported");
    expect(container.querySelectorAll('[role="progressbar"]')).toHaveLength(0);
  });

  it("shows a loading skeleton and retryable error for the live feed", async () => {
    useSystemStore.setState({ feedStatus: "connecting", metrics: null });
    await render(<CpuPage />);
    expect(container.textContent).toContain("Loading…");

    await act(async () => {
      root?.unmount();
    });
    container.remove();

    useSystemStore.setState({
      feedStatus: "error",
      feedError: new BackendError("monitoring_error", "collector crashed"),
      metrics: null,
    });
    await render(<CpuPage />);

    expect(container.textContent).toContain("collector crashed");
    const nonce = useSystemStore.getState().feedRetryNonce;
    await clickButton("Retry");
    expect(useSystemStore.getState().feedRetryNonce).toBe(nonce + 1);
    expect(useSystemStore.getState().feedStatus).toBe("connecting");
  });
});

describe("MemoryPage", () => {
  it("renders RAM, cache, swap and history details", async () => {
    useSystemStore.setState({
      metrics: sampleMetrics,
      feedStatus: "live",
      history: {
        cpuUsage: [],
        memoryUsedPercent: [{ timestampMs: 1_700_000_000_000, value: 50 }],
      },
    });

    await render(<MemoryPage />);

    const text = container.textContent ?? "";
    expect(text).toContain("50.0%");
    expect(text).toContain("8.0 GiB of 16.0 GiB RAM in use");
    expect(text).toContain("Page cache reported by /proc/meminfo");
    expect(text).toContain("Memory breakdown");
    expect(text).toContain("Swap");
    expect(text).toContain("512 MiB");
    expect(text).toContain("25.0%");
    expect(container.querySelector('[data-testid="history-chart"]')?.textContent).toBe(
      "Memory utilisation: 1 samples",
    );

    const bars = Array.from(container.querySelectorAll('[role="progressbar"]'));
    expect(bars.map((bar) => bar.getAttribute("aria-label"))).toEqual([
      "Memory utilisation",
      "Swap utilisation",
    ]);
  });

  it("gracefully handles missing cached memory and no swap space", async () => {
    useSystemStore.setState({
      metrics: {
        ...sampleMetrics,
        memory: {
          ...sampleMetrics.memory,
          cachedBytes: null,
          swapTotalBytes: 0,
          swapUsedBytes: 0,
          swapFreeBytes: 0,
          swapUsedPercent: 0,
        },
      },
      feedStatus: "live",
    });

    await render(<MemoryPage />);

    const text = container.textContent ?? "";
    expect(text).toContain("Not reported by /proc/meminfo");
    expect(text).toContain("No swap space is configured on this system.");
    expect(text).toContain("No swap");
    expect(text).toContain("No swap configured on this system");
  });
});

describe("StoragePage", () => {
  it("renders filesystem capacity, flags and I/O statistics", async () => {
    useSystemStore.setState({ metrics: sampleMetrics, feedStatus: "live" });

    await render(<StoragePage />);

    const text = container.textContent ?? "";
    expect(text).toContain("1 mounted filesystem");
    expect(text).toContain("/dev/nvme0n1p2");
    expect(text).toContain("ext4 · SSD");
    expect(text).toContain("40.0%");
    expect(text).toContain("1.0 KiB/s");
    expect(text).toContain("2.0 KiB/s");
    expect(text).toContain("Total 9.5 MiB");
    expect(text).toContain("Total 19.1 MiB");
    expect(text).toContain("200 GiB");
    expect(text).toContain("300 GiB");
    expect(text).toContain("500 GiB");
    expect(container.querySelector('[aria-label="/ usage"]')).not.toBeNull();
  });

  it("marks read-only removables and handles an empty filesystem list", async () => {
    useSystemStore.setState({
      metrics: {
        ...sampleMetrics,
        disks: {
          disks: [
            {
              ...sampleMetrics.disks.disks[0],
              name: "/dev/sdb1",
              mountPoint: "/media/usb",
              isReadOnly: true,
              isRemovable: true,
            },
          ],
          timestampMs: 1_700_000_000_000,
        },
      },
      feedStatus: "live",
    });
    await render(<StoragePage />);
    expect(container.textContent).toContain("read-only, removable");

    await act(async () => {
      root?.unmount();
    });
    container.remove();

    useSystemStore.setState({
      metrics: {
        ...sampleMetrics,
        disks: { disks: [], timestampMs: 1_700_000_000_000 },
      },
      feedStatus: "live",
    });
    await render(<StoragePage />);

    const text = container.textContent ?? "";
    expect(text).toContain("0 mounted filesystems");
    expect(text).toContain("No mounted filesystems were reported by the operating system.");
    expect(text).toContain("No mounted filesystems to report");
    expect(text).not.toContain("0 B");
    expect(container.textContent).toContain("Total capacity—");
  });

  it("refreshes disks on demand and surfaces refresh errors with retry", async () => {
    useSystemStore.setState({ metrics: sampleMetrics, feedStatus: "live" });
    const fresh: DisksSnapshot = {
      disks: [
        {
          ...sampleMetrics.disks.disks[0],
          name: "/dev/sda1",
          mountPoint: "/home",
          fileSystem: "btrfs",
        },
      ],
      timestampMs: 1_700_000_010_000,
    };
    refreshDisks.mockResolvedValueOnce(fresh);

    await render(<StoragePage />);
    await clickButton("Refresh disks");

    expect(refreshDisks).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("/home");
    expect(container.textContent).toContain("btrfs");
    expect(container.textContent).not.toContain("/dev/nvme0n1p2");

    await act(async () => {
      useSystemStore.setState({
        disksError: new BackendError("monitoring_error", "disk refresh failed"),
      });
    });
    expect(container.textContent).toContain("disk refresh failed");

    refreshDisks.mockResolvedValueOnce(fresh);
    await clickButton("Retry");
    expect(refreshDisks).toHaveBeenCalledTimes(2);
    expect(container.textContent).not.toContain("disk refresh failed");
  });
});

describe("ProcessesPage", () => {
  it("loads processes, sorts columns and filters rows", async () => {
    useSystemStore.setState({ processes: sampleProcesses, processesStatus: "ready" });

    await render(<ProcessesPage />);

    let rows = Array.from(container.querySelectorAll("tbody tr"));
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain("postgres");
    expect(rows[1].textContent).toContain("syswatch");
    expect(rows[0].textContent).toContain("systemd (1)");
    expect(rows[0].textContent).toContain("Running");
    expect(rows[0].textContent).toContain("1h 1m 1s");
    expect(rows[0].textContent).toContain("100 MiB");
    expect(container.textContent).toContain("2 processes");
    expect(container.textContent).toContain("Scroll horizontally to view all process columns.");
    expect(container.querySelector('[role="region"]')?.getAttribute("tabindex")).toBe("0");

    const cpuHeader = Array.from(container.querySelectorAll("th")).find((th) =>
      th.textContent?.includes("CPU %"),
    );
    expect(cpuHeader?.getAttribute("aria-sort")).toBe("descending");

    await clickButton("CPU %");
    rows = Array.from(container.querySelectorAll("tbody tr"));
    expect(cpuHeader?.getAttribute("aria-sort")).toBe("ascending");
    expect(rows[0].textContent).toContain("syswatch");

    await clickButton("Memory");
    rows = Array.from(container.querySelectorAll("tbody tr"));
    expect(rows[0].textContent).toContain("postgres");

    const input = container.querySelector("#process-filter") as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    await act(async () => {
      setValue?.call(input, "syswatch");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });

    rows = Array.from(container.querySelectorAll("tbody tr"));
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain("syswatch");
    expect(container.textContent).toContain("Showing 1 of 2");

    await act(async () => {
      setValue?.call(input, "not-a-process");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(container.textContent).toContain("No processes match");
    expect(container.textContent).toContain("Clear filter");
    await clickButton("Clear filter");
    expect(container.querySelectorAll("tbody tr")).toHaveLength(2);
    expect((container.querySelector("#process-filter") as HTMLInputElement).value).toBe("");
  });

  it("distinguishes an empty process list from an unmatched filter", async () => {
    getProcesses.mockResolvedValueOnce({ ...sampleProcesses, processes: [], totalCount: 0 });
    useSystemStore.setState({
      processes: { ...sampleProcesses, processes: [], totalCount: 0 },
      processesStatus: "ready",
    });

    await render(<ProcessesPage />);

    expect(container.textContent).toContain("No processes were reported.");
    expect(container.textContent).not.toContain("No processes match");
    expect(container.textContent).not.toContain("Clear filter");
  });

  it("refreshes manually and polls every two seconds while mounted", async () => {
    vi.useFakeTimers();
    useSystemStore.setState({ processes: sampleProcesses, processesStatus: "ready" });

    await render(<ProcessesPage />);
    expect(getProcesses).toHaveBeenCalledTimes(1);

    await clickButton("Refresh now");
    expect(getProcesses).toHaveBeenCalledTimes(2);

    await act(async () => {
      vi.advanceTimersByTime(2_000);
      await Promise.resolve();
    });
    await flush();
    expect(getProcesses).toHaveBeenCalledTimes(3);
  });

  it("shows a loading skeleton and a retryable error state", async () => {
    useSystemStore.setState({ processes: null, processesStatus: "loading" });

    await render(<ProcessesPage />);
    expect(container.textContent).toContain("Loading…");

    await act(async () => {
      root?.unmount();
    });
    container.remove();

    useSystemStore.setState(initialSystemState);
    getProcesses.mockRejectedValueOnce({
      code: "monitoring_error",
      message: "process list failed",
    });

    await render(<ProcessesPage />);
    expect(container.textContent).toContain("process list failed");

    await clickButton("Retry");
    expect(container.textContent).toContain("2 processes");
    expect(container.textContent).not.toContain("process list failed");
  });
});
