import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "../components/common/Card";
import { PageGuard } from "../components/common/PageGuard";
import { StatusPill } from "../components/common/StatusPill";
import { useNow } from "../hooks/useNow";
import { useAppStore } from "../stores/useAppStore";
import type { AppInfo, HealthStatus } from "../types";
import { formatEpochSeconds, formatUptime } from "../utils/format";

interface DetailRowProps {
  label: string;
  value: ReactNode;
  mono?: boolean;
}

function DetailRow({ label, value, mono = false }: DetailRowProps) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-zinc-800/60 py-2.5 last:border-b-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <dt className="shrink-0 text-sm text-zinc-400">{label}</dt>
      <dd className={`min-w-0 break-all text-right text-sm text-zinc-200 ${mono ? "font-mono" : ""}`}>
        {value}
      </dd>
    </div>
  );
}

function AboutContent({ appInfo, health }: { appInfo: AppInfo; health: HealthStatus | null }) {
  const fetchedAt = useAppStore((state) => state.fetchedAt);
  const now = useNow(1_000);
  const elapsedSinceFetch = fetchedAt ? Math.max(0, Math.floor((now - fetchedAt) / 1_000)) : 0;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-semibold text-zinc-100">
          <Info className="h-5 w-5 text-emerald-400" aria-hidden="true" />
          About SysWatch
        </h2>
        <p className="mt-1 text-sm text-zinc-400">
          Linux system and network observability suite. Native desktop application built with Tauri 2,
          Rust, React and TypeScript.
        </p>
      </div>

      <Card title="Application">
        <dl>
          <DetailRow label="Name" value={appInfo.name} />
          <DetailRow label="Version" value={appInfo.version} mono />
          <DetailRow label="Tauri runtime" value={appInfo.tauriVersion} mono />
          <DetailRow label="Build stage" value="Milestone 1 — Desktop Foundation" />
        </dl>
      </Card>

      <Card title="Host">
        <dl>
          <DetailRow label="Hostname" value={appInfo.hostname} mono />
          <DetailRow label="Operating system" value={appInfo.osName} />
          <DetailRow label="Kernel" value={appInfo.kernelVersion} mono />
          <DetailRow label="Architecture" value={appInfo.architecture} mono />
          <DetailRow
            label="System uptime"
            value={formatUptime(appInfo.uptimeSeconds + elapsedSinceFetch)}
            mono
          />
        </dl>
      </Card>

      <Card title="Backend">
        <dl>
          <DetailRow
            label="Health"
            value={
              health ? (
                <StatusPill status="ready" health={health} />
              ) : (
                "unknown"
              )
            }
          />
          <DetailRow
            label="Backend uptime"
            value={health ? formatUptime(health.backendUptimeSeconds) : "—"}
            mono
          />
          <DetailRow label="Backend started" value={formatEpochSeconds(appInfo.backendStartedAtUnix)} />
          <DetailRow
            label="Structured log directory"
            value={appInfo.logDirectory ?? "File logging disabled"}
            mono
          />
        </dl>
      </Card>
    </div>
  );
}

export function AboutPage() {
  return (
    <PageGuard>
      {(data) => <AboutContent appInfo={data.appInfo} health={data.health} />}
    </PageGuard>
  );
}
