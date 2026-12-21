export interface PingResult {
  target: string;
  success: boolean;
  count: number;
  transmitted: number;
  received: number;
  packetLossPercent: number;
  minRttMs: number | null;
  maxRttMs: number | null;
  avgRttMs: number | null;
  rttsMs: number[];
  error: string | null;
}

export interface DnsResult {
  query: string;
  queryType: string;
  records: string[];
  durationMs: number;
  success: boolean;
  error: string | null;
}

export interface TcpResult {
  host: string;
  port: number;
  success: boolean;
  durationMs: number;
  error: string | null;
}

export interface HttpResult {
  url: string;
  success: boolean;
  statusCode: number | null;
  statusText: string | null;
  durationMs: number;
  error: string | null;
}

export interface TraceHop {
  hopNumber: number;
  host: string;
  ip: string | null;
  rttMs: number | null;
}

export interface TracepathResult {
  target: string;
  success: boolean;
  hops: TraceHop[];
  error: string | null;
}
