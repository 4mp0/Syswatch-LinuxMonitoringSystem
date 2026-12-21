export interface ConnectionInfo {
  protocol: string;
  localAddress: string;
  localPort: number;
  remoteAddress: string;
  remotePort: number;
  state: string;
  pid: number | null;
  processName: string | null;
}

export interface RouteInfo {
  destination: string;
  gateway: string;
  netmask: string;
  flags: string;
  metric: number;
  iface: string;
}

export interface ListeningPortInfo {
  protocol: string;
  address: string;
  port: number;
  pid: number | null;
  processName: string | null;
}

export interface FirewallStatus {
  active: boolean;
  backend: string;
  rulesetSummary: string;
  error: string | null;
}
