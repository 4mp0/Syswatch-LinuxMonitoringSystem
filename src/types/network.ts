import type { HistoryPoint } from "./system";

export type NetworkInterfaceKind =
  | "Ethernet"
  | "Wireless"
  | "Loopback"
  | "Virtual"
  | "Unknown";

/** One network interface with link metadata, addresses and counters. */
export interface NetworkInterfaceInfo {
  name: string;
  kind: NetworkInterfaceKind;
  /** Kernel operational state (up, down, unknown, dormant, ...). */
  operState: string;
  isUp: boolean;
  isLoopback: boolean;
  macAddress: string | null;
  /** IPv4 addresses in CIDR notation. */
  ipv4Addresses: string[];
  /** IPv6 addresses in CIDR notation. */
  ipv6Addresses: string[];
  mtu: number | null;
  /** Link speed in megabits per second when reported by the driver. */
  speedMbps: number | null;
  rxBytes: number;
  txBytes: number;
  rxPackets: number;
  txPackets: number;
  rxErrors: number;
  txErrors: number;
  rxDropped: number;
  txDropped: number;
  rxBytesPerSecond: number;
  txBytesPerSecond: number;
}

/** Aggregate counters across all non-loopback interfaces. */
export interface NetworkTotals {
  rxBytes: number;
  txBytes: number;
  rxPackets: number;
  txPackets: number;
  rxErrors: number;
  txErrors: number;
  rxDropped: number;
  txDropped: number;
  rxBytesPerSecond: number;
  txBytesPerSecond: number;
}

export interface NetworkSnapshot {
  interfaces: NetworkInterfaceInfo[];
  totals: NetworkTotals;
  primaryInterface: string | null;
  timestampMs: number;
}

/** Aggregate traffic history (bytes per second, oldest sample first). */
export interface NetworkHistory {
  downloadBytesPerSecond: HistoryPoint[];
  uploadBytesPerSecond: HistoryPoint[];
}
