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
        available: false,
        summary: "Overall and per-core utilisation, frequency, load averages and usage history.",
      },
      {
        id: "system.memory",
        label: "Memory",
        icon: MemoryStick,
        milestone: "M2",
        available: false,
        summary: "RAM and swap consumption, cache usage and memory history.",
      },
      {
        id: "system.storage",
        label: "Storage",
        icon: HardDrive,
        milestone: "M2",
        available: false,
        summary: "Disks, partitions, mounted filesystems and I/O statistics.",
      },
      {
        id: "system.processes",
        label: "Processes",
        icon: ListTree,
        milestone: "M2",
        available: false,
        summary: "Running processes with CPU, memory, parentage and process state.",
      },
      {
        id: "system.sensors",
        label: "Sensors",
        icon: Thermometer,
        milestone: "M7",
        available: false,
        summary: "Hardware temperatures and fan speeds discovered through hwmon.",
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
        available: false,
        summary: "Interface discovery, addressing, link state and packet counters.",
      },
      {
        id: "network.traffic",
        label: "Traffic",
        icon: Activity,
        milestone: "M3",
        available: false,
        summary: "Real-time upload and download throughput with traffic history.",
      },
      {
        id: "network.connections",
        label: "Connections",
        icon: Cable,
        milestone: "M5",
        available: false,
        summary: "Active TCP connections, UDP sockets and listening ports.",
      },
      {
        id: "network.routing",
        label: "Routing",
        icon: Route,
        milestone: "M5",
        available: false,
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
        available: false,
        summary: "ICMP reachability, latency statistics and packet loss.",
      },
      {
        id: "diagnostics.dns",
        label: "DNS Lookup",
        icon: Globe,
        milestone: "M4",
        available: false,
        summary: "A, AAAA, MX, NS, TXT, CNAME and reverse DNS lookups.",
      },
      {
        id: "diagnostics.tcp",
        label: "TCP Test",
        icon: ArrowLeftRight,
        milestone: "M4",
        available: false,
        summary: "TCP connectivity checks against a host and port.",
      },
      {
        id: "diagnostics.http",
        label: "HTTP Check",
        icon: Server,
        milestone: "M4",
        available: false,
        summary: "HTTP and HTTPS endpoint status, latency and timeout handling.",
      },
      {
        id: "diagnostics.tracepath",
        label: "Tracepath",
        icon: Waypoints,
        milestone: "M4",
        available: false,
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
        available: false,
        summary: "Listening ports and the services bound to network interfaces.",
      },
      {
        id: "security.firewall",
        label: "Firewall",
        icon: ShieldCheck,
        milestone: "M5",
        available: false,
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
        available: false,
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
        available: false,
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
