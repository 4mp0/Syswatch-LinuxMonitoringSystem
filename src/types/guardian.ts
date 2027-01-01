export type GuardianSeverity = "ok" | "warning" | "critical" | "disabled";

export interface GuardianSettings {
  enabled: boolean;
  ttsEnabled: boolean;
  warningPercent: number;
  criticalPercent: number;
  cooldownSecs: number;
  voiceCommand: string;
}

export interface GuardianCulprit {
  pid: number;
  name: string;
  memoryBytes: number;
  memoryPercent: number;
  category: string;
  ports: number[];
  canStop: boolean;
}

export interface GuardianStatus {
  enabled: boolean;
  ttsEnabled: boolean;
  ttsAvailable: boolean;
  ttsEngine: string | null;
  voiceCommand: string;
  severity: GuardianSeverity;
  memoryUsedPercent: number;
  memoryUsedBytes: number;
  memoryTotalBytes: number;
  warningPercent: number;
  criticalPercent: number;
  cooldownSecs: number;
  culprits: GuardianCulprit[];
  lastSpokenAtMs: number | null;
  lastMessage: string | null;
  lastError: string | null;
  updatedAtMs: number;
}
