import {
  AlertTriangle,
  CheckCircle2,
  MemoryStick,
  RefreshCw,
  Server,
  Shield,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useState } from "react";
import { Card } from "../../components/common/Card";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { PageGuard } from "../../components/common/PageGuard";
import { PageSkeleton } from "../../components/common/PageSkeleton";
import { UsageBar } from "../../components/system/UsageBar";
import { useGuardianStatus } from "../../hooks/useGuardianStatus";
import { stopGuardianCulprit } from "../../services/backend";
import type { GuardianCulprit, GuardianSeverity, GuardianStatus } from "../../types";
import {
  formatBytes,
  formatPercent,
  formatTimestampClock,
  usageTone,
} from "../../utils/system";

const SEVERITY_META: Record<GuardianSeverity, { label: string; className: string }> = {
  ok: {
    label: "Healthy",
    className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  },
  warning: {
    label: "Warning",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  },
  critical: {
    label: "Critical",
    className: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  },
  disabled: {
    label: "Disabled",
    className: "border-zinc-700 bg-zinc-800/60 text-zinc-300",
  },
};

const CATEGORY_LABELS: Record<string, string> = {
  "dev-server": "Dev server",
  database: "Database",
  container: "Container",
  ai: "AI runtime",
  "web-server": "Web server",
};

function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category;
}

function ttsSummary(status: GuardianStatus): string {
  if (!status.ttsEnabled) {
    return "Voice warnings are off. Enable them in Settings → RAM Guardian.";
  }
  if (!status.ttsAvailable) {
    return "Voice warnings are on, but no TTS engine is available. Install speech-dispatcher (spd-say) or espeak-ng, or set a custom command in Settings.";
  }
  return `Voice warnings are on via ${status.ttsEngine ?? "custom engine"}.`;
}

function GuardianContent() {
  const { status, loading, error, refresh } = useGuardianStatus();
  const [confirmPid, setConfirmPid] = useState<number | null>(null);
  const [pendingPid, setPendingPid] = useState<number | null>(null);
  const [stopNotice, setStopNotice] = useState<string | null>(null);
  const [stopError, setStopError] = useState<string | null>(null);

  const stopCulprit = async (culprit: GuardianCulprit) => {
    setPendingPid(culprit.pid);
    setStopNotice(null);
    setStopError(null);
    try {
      await stopGuardianCulprit(culprit.pid, culprit.name);
      setStopNotice(
        `SIGTERM sent to ${culprit.name} (PID ${culprit.pid}). The background list refreshes shortly.`,
      );
      refresh();
    } catch (cause) {
      setStopError(cause instanceof Error ? cause.message : "Unable to stop the selected process.");
    } finally {
      setPendingPid(null);
      setConfirmPid(null);
    }
  };

  if (loading && !status) {
    return <PageSkeleton />;
  }

  if (!status) {
    return (
      <ErrorBanner
        message={error ?? "RAM guardian status is unavailable."}
        onRetry={refresh}
      />
    );
  }

  const severity = SEVERITY_META[status.severity] ?? SEVERITY_META.disabled;
  const memoryTone = usageTone(status.memoryUsedPercent);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              Background RAM guardian
            </div>
            <h2 className="mt-1 text-2xl font-semibold text-zinc-50">
              <span className={`font-mono tabular-nums ${memoryTone.text}`}>
                {formatPercent(status.memoryUsedPercent)}
              </span>{" "}
              RAM in use
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              {formatBytes(status.memoryUsedBytes)} of {formatBytes(status.memoryTotalBytes)} ·
              warning {status.warningPercent}% · critical {status.criticalPercent}%
            </p>
            <div className="mt-3 max-w-xl">
              <UsageBar
                label="RAM guardian memory utilisation"
                value={status.memoryUsedPercent}
                valueLabel={`${formatPercent(status.memoryUsedPercent)} of RAM used`}
              />
            </div>
            <p className="mt-2 text-xs text-zinc-400">
              {status.enabled
                ? "Watching memory and background server processes every few seconds."
                : "The RAM guardian is disabled in Settings."}
            </p>
          </div>
          <div className="flex flex-col items-end gap-3">
            <span
              className={`rounded-full border px-2.5 py-1 text-xs font-medium uppercase ${severity.className}`}
            >
              {severity.label}
            </span>
            <button
              type="button"
              onClick={refresh}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>
      </section>

      {error && <ErrorBanner message={error} onRetry={refresh} />}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Voice warnings"
          icon={
            status.ttsEnabled && status.ttsAvailable ? (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            )
          }
        >
          <p className="text-sm text-zinc-300">{ttsSummary(status)}</p>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex items-baseline justify-between gap-4 border-b border-zinc-800/60 pb-2">
              <dt className="text-zinc-400">Cooldown</dt>
              <dd className="font-mono text-zinc-200">{status.cooldownSecs}s</dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 border-b border-zinc-800/60 pb-2">
              <dt className="text-zinc-400">Last spoken</dt>
              <dd className="font-mono text-zinc-200">
                {status.lastSpokenAtMs ? formatTimestampClock(status.lastSpokenAtMs) : "—"}
              </dd>
            </div>
            <div className="border-b border-zinc-800/60 pb-2">
              <dt className="text-zinc-400">Last spoken warning</dt>
              <dd className="mt-1 break-words text-zinc-200">
                {status.lastMessage ?? "No voice warning has been spoken yet."}
              </dd>
            </div>
            {status.lastError && (
              <div>
                <dt className="text-amber-300">Last voice error</dt>
                <dd className="mt-1 break-words text-amber-200">{status.lastError}</dd>
              </div>
            )}
          </dl>
        </Card>

        <Card
          title="How it helps"
          icon={<MemoryStick className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          <ul className="space-y-2 text-sm text-zinc-300">
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
              Watches RAM in the background and escalates from warning to critical severity.
            </li>
            <li className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
              Detects background dev servers, databases, containers, web servers and AI runtimes.
            </li>
            <li className="flex gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
              Spoken warnings name the largest culprit. Stopping a process sends SIGTERM and asks
              for confirmation first.
            </li>
          </ul>
        </Card>
      </div>

      {stopNotice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300"
        >
          <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          {stopNotice}
        </div>
      )}
      {stopError && <ErrorBanner title="Unable to stop process" message={stopError} />}

      <Card
        title="Background servers & databases"
        icon={<Server className="h-3.5 w-3.5" aria-hidden="true" />}
        action={
          <span className="text-xs text-zinc-400">
            {status.culprits.length} detected · sorted by RAM
          </span>
        }
      >
        {status.culprits.length === 0 ? (
          <p className="rounded-lg border border-dashed border-zinc-800 px-4 py-8 text-center text-sm text-zinc-400">
            No background server, database, container or AI runtime processes were detected.
          </p>
        ) : (
          <div
            role="region"
            aria-label="Background RAM culprits; scroll horizontally to view all columns"
            tabIndex={0}
            className="overflow-x-auto rounded-lg border border-zinc-800/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
          >
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <caption className="sr-only">
                Detected background servers and databases sorted by memory usage
              </caption>
              <thead className="bg-zinc-950/60 text-[11px] uppercase tracking-wider text-zinc-400">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold">Process</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Category</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">Memory</th>
                  <th scope="col" className="px-3 py-2 font-semibold">Ports</th>
                  <th scope="col" className="px-3 py-2 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {status.culprits.map((culprit) => {
                  const isPending = pendingPid === culprit.pid;
                  const isConfirming = confirmPid === culprit.pid;
                  return (
                    <tr key={`${culprit.pid}-${culprit.name}`} className="align-top">
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-zinc-100">{culprit.name}</div>
                        <div className="font-mono text-xs text-zinc-400">PID {culprit.pid}</div>
                      </td>
                      <td className="px-3 py-2.5 text-zinc-300">
                        {categoryLabel(culprit.category)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-zinc-100">
                        {formatBytes(culprit.memoryBytes)}
                        <div className="text-xs text-zinc-400">
                          {formatPercent(culprit.memoryPercent)}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs text-zinc-300">
                        {culprit.ports.length > 0 ? culprit.ports.join(", ") : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {!culprit.canStop ? (
                          <span className="text-xs text-zinc-500" title="Protected or owned by another user">
                            Not stoppable
                          </span>
                        ) : isConfirming ? (
                          <div className="flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => void stopCulprit(culprit)}
                              disabled={isPending}
                              className="rounded-lg border border-rose-500/40 bg-rose-500/20 px-3 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-500/30 disabled:cursor-wait disabled:opacity-60"
                            >
                              {isPending ? "Stopping…" : "Confirm stop"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmPid(null)}
                              disabled={isPending}
                              className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 transition hover:bg-zinc-800 disabled:opacity-60"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmPid(culprit.pid);
                              setStopNotice(null);
                              setStopError(null);
                            }}
                            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-200"
                          >
                            Stop server…
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-zinc-400">
          Only recognized background server/database processes owned by your user can be stopped.
          SysWatch never targets itself, its parent process, or system processes.
        </p>
      </Card>
    </div>
  );
}

export function GuardianPage() {
  return <PageGuard>{() => <GuardianContent />}</PageGuard>;
}
