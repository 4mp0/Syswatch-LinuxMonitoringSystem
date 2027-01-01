import type { LucideIcon } from "lucide-react";
import {
  Activity,
  ArrowLeftRight,
  Bell,
  Cable,
  Cpu,
  Globe,
  HardDrive,
  Info,
  LayoutDashboard,
  ListTree,
  MemoryStick,
  Network,
  Radio,
  Route,
  Server,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Thermometer,
  Waypoints,
} from "lucide-react";

/** Every navigable destination in the application. */
export type RouteId =
  | "overview"
  | "system.cpu"
  | "system.memory"
  | "system.storage"
  | "system.processes"
  | "system.sensors"
  | "system.guardian"
  | "network.interfaces"
  | "network.traffic"
  | "network.connections"
  | "network.routing"
  | "diagnostics.ping"
  | "diagnostics.dns"
  | "diagnostics.tcp"
  | "diagnostics.http"
  | "diagnostics.tracepath"
  | "security.ports"
  | "security.firewall"
  | "analytics.alerts"
  | "settings"
  | "about";

export const MILESTONES = {
  M1: "Desktop Foundation",
  M2: "System Monitoring",
  M3: "Network Monitoring",
  M4: "Network Diagnostics",
  M5: "Connection & Security Visibility",
  M6: "Database & Analytics",
  M7: "Hardware & Optimization",
  M8: "Packaging & Release",
} as const;

export type MilestoneId = keyof typeof MILESTONES;

export function milestoneLabel(id: MilestoneId): string {
  return `Milestone ${id.slice(1)} — ${MILESTONES[id]}`;
}

export interface NavItem {
  id: RouteId;
  label: string;
  icon: LucideIcon;
  /** Milestone that delivers the module behind this route. */
  milestone: MilestoneId;
  /** Whether the route has a real implementation in the current build. */
  available: boolean;
  summary: string;
}

export interface NavSection {
  id: string;
  /** Empty string hides the section heading in the sidebar. */
  label: string;
  items: NavItem[];
}

export const NAVIGATION: NavSection[] = [
  {
    id: "overview",
    label: "",
    items: [
      {
        id: "overview",
        label: "Overview",
        icon: LayoutDashboard,
        milestone: "M1",
        available: true,
        summary: "At-a-glance system identity and health.",
      },
    ],
  },
  {
    id: "system",
    label: "System",
    items: [
      {
        id: "system.cpu",
        label: "CPU",
        icon: Cpu,
        milestone: "M2",
        available: true,
        summary: "Overall and per-core utilisation, frequency, load averages and usage history.",
      },
      {
        id: "system.memory",
        label: "Memory",
        icon: MemoryStick,
        milestone: "M2",
        available: true,
        summary: "RAM and swap consumption, cache usage and memory history.",
      },
      {
        id: "system.storage",
        label: "Storage",
        icon: HardDrive,
        milestone: "M2",
        available: true,
        summary: "Disks, partitions, mounted filesystems and I/O statistics.",
      },
      {
        id: "system.processes",
        label: "Processes",
        icon: ListTree,
        milestone: "M2",
        available: true,
        summary: "Running processes with CPU, memory, parentage and process state.",
      },
      {
        id: "system.sensors",
        label: "Sensors",
        icon: Thermometer,
        milestone: "M7",
        available: true,
        summary: "Hardware temperatures and fan speeds discovered through hwmon.",
      },
      {
        id: "system.guardian",
        label: "RAM Guardian",
        icon: ShieldAlert,
        milestone: "M7",
        available: true,
        summary: "Background RAM watchdog with spoken alerts and one-click stop for memory-hungry servers.",
      },
    ],
  },
  {
    id: "network",
    label: "Network",
    items: [
      {
        id: "network.interfaces",
        label: "Interfaces",
        icon: Network,
        milestone: "M3",
        available: true,
        summary: "Interface discovery, addressing, link state and packet counters.",
      },
      {
        id: "network.traffic",
        label: "Traffic",
        icon: Activity,
        milestone: "M3",
        available: true,
        summary: "Real-time upload and download throughput with traffic history.",
      },
      {
        id: "network.connections",
        label: "Connections",
        icon: Cable,
        milestone: "M5",
        available: true,
        summary: "Active TCP connections, UDP sockets and listening ports.",
      },
      {
        id: "network.routing",
        label: "Routing",
        icon: Route,
        milestone: "M5",
        available: true,
        summary: "IPv4 and IPv6 routing tables, default gateway and route metrics.",
      },
    ],
  },
  {
    id: "diagnostics",
    label: "Diagnostics",
    items: [
      {
        id: "diagnostics.ping",
        label: "Ping",
        icon: Radio,
        milestone: "M4",
        available: true,
        summary: "ICMP reachability, latency statistics and packet loss.",
      },
      {
        id: "diagnostics.dns",
        label: "DNS Lookup",
        icon: Globe,
        milestone: "M4",
        available: true,
        summary: "A, AAAA, MX, NS, TXT, CNAME and reverse DNS lookups.",
      },
      {
        id: "diagnostics.tcp",
        label: "TCP Test",
        icon: ArrowLeftRight,
        milestone: "M4",
        available: true,
        summary: "TCP connectivity checks against a host and port.",
      },
      {
        id: "diagnostics.http",
        label: "HTTP Check",
        icon: Server,
        milestone: "M4",
        available: true,
        summary: "HTTP and HTTPS endpoint status, latency and timeout handling.",
      },
      {
        id: "diagnostics.tracepath",
        label: "Tracepath",
        icon: Waypoints,
        milestone: "M4",
        available: true,
        summary: "Network path diagnostics with per-hop addresses and round-trip times.",
      },
    ],
  },
  {
    id: "security",
    label: "Security",
    items: [
      {
        id: "security.ports",
        label: "Listening Ports",
        icon: Shield,
        milestone: "M5",
        available: true,
        summary: "Listening ports and the services bound to network interfaces.",
      },
      {
        id: "security.firewall",
        label: "Firewall",
        icon: ShieldCheck,
        milestone: "M5",
        available: true,
        summary: "Read-only visibility into nftables status and rules.",
      },
    ],
  },
  {
    id: "analytics",
    label: "Analytics",
    items: [
      {
        id: "analytics.alerts",
        label: "Alerts",
        icon: Bell,
        milestone: "M6",
        available: true,
        summary: "Threshold-based health alerts with history and acknowledgement.",
      },
    ],
  },
  {
    id: "app",
    label: "",
    items: [
      {
        id: "settings",
        label: "Settings",
        icon: Settings,
        milestone: "M6",
        available: true,
        summary: "Collection intervals, retention policies, alert thresholds and logging.",
      },
      {
        id: "about",
        label: "About",
        icon: Info,
        milestone: "M1",
        available: true,
        summary: "Application, host and backend details.",
      },
    ],
  },
];

export const DEFAULT_ROUTE: RouteId = "overview";

export interface NavEntry {
  item: NavItem;
  section: NavSection;
}

const NAV_INDEX: ReadonlyMap<string, NavEntry> = new Map(
  NAVIGATION.flatMap((section) => section.items.map((item) => [item.id, { item, section }] as const)),
);

export function findNavEntry(route: RouteId): NavEntry | undefined {
  return NAV_INDEX.get(route);
}
