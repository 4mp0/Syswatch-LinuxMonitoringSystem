export interface AlertInfo {
  id: number;
  title: string;
  severity: string;
  message: string;
  timestampMs: number;
  acknowledged: boolean;
}

export interface AppSettings {
  collectionIntervalSecs: number;
  retentionDays: number;
  cpuWarningPercent: number;
  cpuCriticalPercent: number;
  memoryWarningPercent: number;
  memoryCriticalPercent: number;
  logLevel: "error" | "warn" | "info" | "debug" | "trace";
}

export interface AnalyticsHistoryPoint {
  timestampMs: number;
  cpuPercent: number;
  memoryPercent: number;
}
