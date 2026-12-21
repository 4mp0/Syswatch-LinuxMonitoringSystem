import { describe, expect, it } from "vitest";
import type { DiskInfo, ProcessInfo } from "../types";
import {
  aggregateDisks,
  filterAndSortProcesses,
  formatBytes,
  formatBytesPerSecond,
  formatFrequency,
  formatPercent,
  formatTimestampClock,
  processStatusTone,
  usageTone,
} from "./system";

function process(overrides: Partial<ProcessInfo>): ProcessInfo {
  return {
    pid: 100,
    name: "process",
    cpuUsagePercent: 0,
    memoryBytes: 0,
    memoryPercent: 0,
    virtualMemoryBytes: 0,
    status: "Sleeping",
    parentPid: null,
    parentName: null,
    runTimeSeconds: 10,
    ...overrides,
  };
}

function disk(overrides: Partial<DiskInfo>): DiskInfo {
  return {
    name: "/dev/sda1",
    mountPoint: "/",
    fileSystem: "ext4",
    kind: "HDD",
    totalBytes: 1000,
    usedBytes: 250,
    availableBytes: 750,
    usagePercent: 25,
    isRemovable: false,
    isReadOnly: false,
    readBytesPerSecond: 0,
    writeBytesPerSecond: 0,
    totalReadBytes: 0,
    totalWrittenBytes: 0,
    ...overrides,
  };
}

describe("formatBytes", () => {
  it("uses binary units with sensible precision", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1024)).toBe("1.0 KiB");
    expect(formatBytes(1536)).toBe("1.5 KiB");
    expect(formatBytes(100 * 1024)).toBe("100 KiB");
    expect(formatBytes(16 * 1024 ** 3)).toBe("16.0 GiB");
  });

  it("returns a placeholder for invalid values", () => {
    expect(formatBytes(Number.NaN)).toBe("—");
    expect(formatBytes(-1)).toBe("—");
    expect(formatBytes(Number.POSITIVE_INFINITY)).toBe("—");
  });
});

describe("formatBytesPerSecond", () => {
  it("appends a per-second suffix", () => {
    expect(formatBytesPerSecond(1024)).toBe("1.0 KiB/s");
    expect(formatBytesPerSecond(0)).toBe("0 B/s");
    expect(formatBytesPerSecond(-5)).toBe("—");
  });
});

describe("formatPercent", () => {
  it("formats with fixed digits and clamps negatives", () => {
    expect(formatPercent(12.345)).toBe("12.3%");
    expect(formatPercent(12.345, 2)).toBe("12.35%");
    expect(formatPercent(0)).toBe("0.0%");
    expect(formatPercent(-3)).toBe("0.0%");
    expect(formatPercent(Number.NaN)).toBe("—");
  });
});

describe("formatFrequency", () => {
  it("formats MHz and GHz values", () => {
    expect(formatFrequency(null)).toBe("—");
    expect(formatFrequency(0)).toBe("—");
    expect(formatFrequency(800)).toBe("800 MHz");
    expect(formatFrequency(3800)).toBe("3.80 GHz");
    expect(formatFrequency(1000)).toBe("1.00 GHz");
  });
});

describe("formatTimestampClock", () => {
  it("formats valid timestamps and rejects invalid ones", () => {
    expect(formatTimestampClock(0)).toBe("—");
    expect(formatTimestampClock(Number.NaN)).toBe("—");
    const formatted = formatTimestampClock(1_700_000_000_000);
    expect(formatted).not.toBe("—");
    expect(formatted.length).toBeGreaterThan(0);
  });
});

describe("usageTone", () => {
  it("maps utilisation thresholds to distinct tones", () => {
    expect(usageTone(10).bar).toBe("bg-emerald-400");
    expect(usageTone(74.9).bar).toBe("bg-emerald-400");
    expect(usageTone(75).bar).toBe("bg-amber-400");
    expect(usageTone(89.9).bar).toBe("bg-amber-400");
    expect(usageTone(90).bar).toBe("bg-rose-400");
    expect(usageTone(Number.NaN).bar).toBe("bg-zinc-500");
  });
});

describe("processStatusTone", () => {
  it("gives distinct tones to critical process states", () => {
    expect(processStatusTone("Running")).toContain("emerald");
    expect(processStatusTone("Zombie")).toContain("rose");
    expect(processStatusTone("Dead")).toContain("rose");
    expect(processStatusTone("Stopped")).toContain("amber");
    expect(processStatusTone("Sleeping")).toContain("zinc");
  });
});

describe("filterAndSortProcesses", () => {
  const processes = [
    process({ pid: 30, name: "nginx", cpuUsagePercent: 5, memoryBytes: 200, status: "Sleeping" }),
    process({ pid: 10, name: "systemd", cpuUsagePercent: 1, memoryBytes: 500, status: "Sleeping" }),
    process({ pid: 20, name: "postgres", cpuUsagePercent: 20, memoryBytes: 900, status: "Running", parentPid: 10, parentName: "systemd" }),
    process({ pid: 40, name: "idle-worker", cpuUsagePercent: 0, memoryBytes: 100, status: "Idle", parentPid: 20, parentName: "postgres" }),
  ];

  it("filters by name, PID and parent case-insensitively", () => {
    expect(filterAndSortProcesses(processes, "POST", { key: "pid", direction: "asc" }).map((p) => p.pid)).toEqual([20, 40]);
    expect(filterAndSortProcesses(processes, "10", { key: "pid", direction: "asc" }).map((p) => p.pid)).toEqual([10, 20]);
    expect(filterAndSortProcesses(processes, "systemd", { key: "pid", direction: "asc" }).map((p) => p.pid)).toEqual([10, 20]);
    expect(filterAndSortProcesses(processes, "  nginx ", { key: "pid", direction: "asc" }).map((p) => p.pid)).toEqual([30]);
    expect(filterAndSortProcesses(processes, "missing", { key: "pid", direction: "asc" })).toEqual([]);
  });

  it("sorts by CPU, memory, name, PID and state without mutating the input", () => {
    const original = processes.map((p) => p.pid);
    expect(filterAndSortProcesses(processes, "", { key: "cpu", direction: "desc" }).map((p) => p.pid)).toEqual([20, 30, 10, 40]);
    expect(filterAndSortProcesses(processes, "", { key: "memory", direction: "desc" }).map((p) => p.pid)).toEqual([20, 10, 30, 40]);
    expect(filterAndSortProcesses(processes, "", { key: "name", direction: "asc" }).map((p) => p.pid)).toEqual([40, 30, 20, 10]);
    expect(filterAndSortProcesses(processes, "", { key: "pid", direction: "desc" }).map((p) => p.pid)).toEqual([40, 30, 20, 10]);
    const byStatus = filterAndSortProcesses(processes, "", { key: "status", direction: "asc" }).map((p) => p.pid);
    expect(byStatus).toEqual([40, 20, 10, 30]);
    expect(processes.map((p) => p.pid)).toEqual(original);
  });

  it("uses ascending PID as a stable tie-breaker", () => {
    const tied = [
      process({ pid: 9, name: "b", cpuUsagePercent: 5 }),
      process({ pid: 4, name: "a", cpuUsagePercent: 5 }),
    ];
    expect(filterAndSortProcesses(tied, "", { key: "cpu", direction: "desc" }).map((p) => p.pid)).toEqual([4, 9]);
    expect(filterAndSortProcesses(tied, "", { key: "cpu", direction: "asc" }).map((p) => p.pid)).toEqual([4, 9]);
  });
});

describe("aggregateDisks", () => {
  it("sums capacity and usage across filesystems", () => {
    const result = aggregateDisks([
      disk({ totalBytes: 1000, usedBytes: 250, availableBytes: 750 }),
      disk({ mountPoint: "/home", totalBytes: 3000, usedBytes: 750, availableBytes: 2250 }),
    ]);
    expect(result).toEqual({
      count: 2,
      totalBytes: 4000,
      usedBytes: 1000,
      availableBytes: 3000,
      usagePercent: 25,
    });
  });

  it("handles an empty disk list", () => {
    expect(aggregateDisks([])).toEqual({
      count: 0,
      totalBytes: 0,
      usedBytes: 0,
      availableBytes: 0,
      usagePercent: 0,
    });
  });
});
