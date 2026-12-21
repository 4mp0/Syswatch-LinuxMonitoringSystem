/** One-minute, five-minute and fifteen-minute load averages. */
export interface LoadAverage {
  one: number;
  five: number;
  fifteen: number;
}

/** CPU reading from the Rust backend. */
export interface CpuSnapshot {
  model: string;
  vendor: string | null;
  logicalCores: number;
  physicalCores: number | null;
  frequencyMhz: number | null;
  usagePercent: number;
  perCorePercent: number[];
  loadAverage: LoadAverage;
  timestampMs: number;
}

/** Memory and swap reading; all sizes are bytes. */
export interface MemorySnapshot {
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  freeBytes: number;
  cachedBytes: number | null;
  usedPercent: number;
  swapTotalBytes: number;
  swapUsedBytes: number;
  swapFreeBytes: number;
  swapUsedPercent: number;
  timestampMs: number;
}

/** One process row. `cpuUsagePercent` is single-core usage and can exceed 100. */
export interface ProcessInfo {
  pid: number;
  name: string;
  cpuUsagePercent: number;
  memoryBytes: number;
  memoryPercent: number;
  virtualMemoryBytes: number;
  status: string;
  parentPid: number | null;
  parentName: string | null;
  runTimeSeconds: number;
}

/** Snapshot of all processes visible to the current user. */
export interface ProcessesSnapshot {
  processes: ProcessInfo[];
  totalCount: number;
  timestampMs: number;
}

/** One mounted filesystem with capacity and I/O counters. */
export interface DiskInfo {
  name: string;
  mountPoint: string;
  fileSystem: string;
  kind: string;
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  usagePercent: number;
  isRemovable: boolean;
  isReadOnly: boolean;
  readBytesPerSecond: number;
  writeBytesPerSecond: number;
  totalReadBytes: number;
  totalWrittenBytes: number;
}

/** Snapshot of every mounted disk/partition discovered by sysinfo. */
export interface DisksSnapshot {
  disks: DiskInfo[];
  timestampMs: number;
}

/** Combined live metrics pushed via the `system-metrics` event every second. */
export interface SystemMetrics {
  cpu: CpuSnapshot;
  memory: MemorySnapshot;
  disks: DisksSnapshot;
}

/** One sample in an in-memory history series. */
export interface HistoryPoint {
  timestampMs: number;
  value: number;
}

/** In-memory CPU and memory history (oldest sample first). */
export interface MetricsHistory {
  cpuUsage: HistoryPoint[];
  memoryUsedPercent: HistoryPoint[];
}
