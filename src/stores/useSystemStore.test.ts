import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DisksSnapshot, ProcessesSnapshot, SystemMetrics } from "../types";

const getProcesses = vi.fn<() => Promise<ProcessesSnapshot>>();
const refreshDisks = vi.fn<() => Promise<DisksSnapshot>>();

vi.mock("../services/backend", () => ({
  getProcesses: () => getProcesses(),
  refreshDisks: () => refreshDisks(),
}));

import { BackendError } from "../services/errors";
import {
  HISTORY_LIMIT,
  appendHistoryPoint,
  initialSystemState,
  useSystemStore,
} from "./useSystemStore";

const metrics: SystemMetrics = {
  cpu: {
    model: "Test CPU",
    vendor: null,
    logicalCores: 2,
    physicalCores: 1,
    frequencyMhz: 3200,
    usagePercent: 15.5,
    perCorePercent: [10, 21],
    loadAverage: { one: 0.5, five: 0.4, fifteen: 0.3 },
    timestampMs: 2_000,
  },
  memory: {
    totalBytes: 1000,
    usedBytes: 500,
    availableBytes: 500,
    freeBytes: 250,
    cachedBytes: 100,
    usedPercent: 50,
    swapTotalBytes: 0,
    swapUsedBytes: 0,
    swapFreeBytes: 0,
    swapUsedPercent: 0,
    timestampMs: 2_000,
  },
  disks: {
    disks: [
      {
        name: "/dev/sda1",
        mountPoint: "/",
        fileSystem: "ext4",
        kind: "SSD",
        totalBytes: 1000,
        usedBytes: 400,
        availableBytes: 600,
        usagePercent: 40,
        isRemovable: false,
        isReadOnly: false,
        readBytesPerSecond: 10,
        writeBytesPerSecond: 20,
        totalReadBytes: 100,
        totalWrittenBytes: 200,
      },
    ],
    timestampMs: 2_000,
  },
};

const processes: ProcessesSnapshot = {
  processes: [],
  totalCount: 0,
  timestampMs: 3_000,
};

beforeEach(() => {
  vi.resetAllMocks();
  useSystemStore.setState(initialSystemState);
});

describe("appendHistoryPoint", () => {
  it("adds points, replaces matching timestamps and caps the series length", () => {
    const start = [{ timestampMs: 1, value: 10 }];
    expect(appendHistoryPoint(start, { timestampMs: 2, value: 20 })).toEqual([
      { timestampMs: 1, value: 10 },
      { timestampMs: 2, value: 20 },
    ]);
    expect(appendHistoryPoint(start, { timestampMs: 1, value: 99 })).toEqual([
      { timestampMs: 1, value: 99 },
    ]);

    let series = appendHistoryPoint([], { timestampMs: 1, value: 1 });
    for (let index = 2; index <= HISTORY_LIMIT + 5; index += 1) {
      series = appendHistoryPoint(series, { timestampMs: index, value: index % 100 });
    }
    expect(series).toHaveLength(HISTORY_LIMIT);
    expect(series[0].timestampMs).toBe(6);
    expect(series.at(-1)?.timestampMs).toBe(HISTORY_LIMIT + 5);
  });

  it("ignores invalid samples", () => {
    const start = [{ timestampMs: 1, value: 10 }];
    expect(appendHistoryPoint(start, { timestampMs: 0, value: 5 })).toBe(start);
    expect(appendHistoryPoint(start, { timestampMs: 2, value: Number.NaN })).toBe(start);
  });
});

describe("useSystemStore", () => {
  it("applies metrics into the snapshot and both history series", () => {
    useSystemStore.getState().applyMetrics(metrics);

    const state = useSystemStore.getState();
    expect(state.metrics).toEqual(metrics);
    expect(state.history.cpuUsage).toEqual([{ timestampMs: 2_000, value: 15.5 }]);
    expect(state.history.memoryUsedPercent).toEqual([{ timestampMs: 2_000, value: 50 }]);
  });

  it("replaces and trims history loaded from the backend", () => {
    const points = Array.from({ length: HISTORY_LIMIT + 10 }, (_, index) => ({
      timestampMs: index + 1,
      value: index,
    }));
    useSystemStore.getState().setHistory({ cpuUsage: points, memoryUsedPercent: points.slice(0, 3) });

    const history = useSystemStore.getState().history;
    expect(history.cpuUsage).toHaveLength(HISTORY_LIMIT);
    expect(history.cpuUsage[0].timestampMs).toBe(11);
    expect(history.memoryUsedPercent).toHaveLength(3);
  });

  it("handles feed lifecycle transitions", () => {
    const error = new BackendError("monitoring_error", "collector failed");
    useSystemStore.getState().applyMetrics(metrics);
    useSystemStore.getState().failFeed(error);

    let state = useSystemStore.getState();
    expect(state.feedStatus).toBe("error");
    expect(state.feedError).toEqual(error);
    expect(state.metrics).toBeNull();
    expect(state.history.cpuUsage).toEqual([]);
    expect(state.history.memoryUsedPercent).toEqual([]);

    const nonce = state.feedRetryNonce;
    useSystemStore.getState().retryFeed();
    state = useSystemStore.getState();
    expect(state.feedStatus).toBe("connecting");
    expect(state.feedError).toBeNull();
    expect(state.feedRetryNonce).toBe(nonce + 1);

    useSystemStore.getState().setFeedLive();
    expect(useSystemStore.getState().feedStatus).toBe("live");
  });

  it("loads processes and surfaces normalized errors", async () => {
    getProcesses.mockResolvedValueOnce(processes);
    await useSystemStore.getState().loadProcesses();

    let state = useSystemStore.getState();
    expect(state.processesStatus).toBe("ready");
    expect(state.processes).toEqual(processes);

    getProcesses.mockRejectedValueOnce({ code: "monitoring_error", message: "monitor unavailable" });
    await useSystemStore.getState().loadProcesses();

    state = useSystemStore.getState();
    expect(state.processesStatus).toBe("error");
    expect(state.processes).toBeNull();
    expect(state.processesError).toMatchObject({
      code: "monitoring_error",
      message: "monitor unavailable",
    });
  });

  it("ignores a concurrent process refresh while one is already in flight", async () => {
    let resolve!: (value: ProcessesSnapshot) => void;
    getProcesses.mockImplementationOnce(
      () =>
        new Promise<ProcessesSnapshot>((res) => {
          resolve = res;
        }),
    );

    const first = useSystemStore.getState().loadProcesses();
    const second = useSystemStore.getState().loadProcesses();
    resolve(processes);
    await Promise.all([first, second]);

    expect(getProcesses).toHaveBeenCalledTimes(1);
    expect(useSystemStore.getState().processes).toEqual(processes);
  });

  it("refreshes the disk snapshot inside existing metrics and reports errors", async () => {
    useSystemStore.getState().applyMetrics(metrics);
    const fresh: DisksSnapshot = {
      disks: [],
      timestampMs: 9_000,
    };
    refreshDisks.mockResolvedValueOnce(fresh);
    await useSystemStore.getState().refreshDiskSnapshot();

    let state = useSystemStore.getState();
    expect(state.refreshingDisks).toBe(false);
    expect(state.metrics?.disks).toEqual(fresh);
    expect(state.metrics?.cpu).toEqual(metrics.cpu);

    refreshDisks.mockRejectedValueOnce({ code: "monitoring_error", message: "disk refresh failed" });
    await useSystemStore.getState().refreshDiskSnapshot();

    state = useSystemStore.getState();
    expect(state.refreshingDisks).toBe(false);
    expect(state.disksError).toMatchObject({ message: "disk refresh failed" });
    expect(state.metrics?.disks).toEqual(fresh);
  });
});
