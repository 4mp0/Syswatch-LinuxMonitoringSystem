import { AlertTriangle, Bell, CheckCircle2, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { PageSkeleton } from "../../components/common/PageSkeleton";
import { acknowledgeAlert, getAlerts, getAnalyticsHistory } from "../../services/backend";
import { AnalyticsHistoryChart } from "../../components/analytics/AnalyticsHistoryChart";
import type { AlertInfo, AnalyticsHistoryPoint } from "../../types";

export function AlertsPage() {
  const [alerts, setAlerts] = useState<AlertInfo[]>([]);
  const [history, setHistory] = useState<AnalyticsHistoryPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [pendingIds, setPendingIds] = useState<Set<number>>(() => new Set());

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError(null);
    setHistoryError(null);
    const [alertsResult, historyResult] = await Promise.allSettled([
      getAlerts(),
      getAnalyticsHistory(24),
    ]);
    if (alertsResult.status === "fulfilled") {
      setAlerts(alertsResult.value);
    } else {
      setError(alertsResult.reason instanceof Error ? alertsResult.reason.message : "Unable to load alerts.");
    }
    if (historyResult.status === "fulfilled") {
      setHistory(historyResult.value);
    } else {
      setHistoryError(historyResult.reason instanceof Error ? historyResult.reason.message : "Unable to load metrics history.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  const acknowledge = async (id: number) => {
    setPendingIds((current) => new Set(current).add(id));
    setError(null);
    try {
      const updated = await acknowledgeAlert(id);
      if (!updated) {
        setError("This alert no longer exists. Refresh the list and try again.");
        return;
      }
      setAlerts((current) =>
        current.map((alert) => alert.id === id ? { ...alert, acknowledged: true } : alert),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to acknowledge alert.");
    } finally {
      setPendingIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  };

  if (loading && alerts.length === 0) return <PageSkeleton />;

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              Database & Analytics
            </div>
            <h2 className="mt-1 text-2xl font-semibold text-zinc-50">System Alerts</h2>
            <p className="mt-1 text-sm text-zinc-400">Stored health alerts and acknowledgement history.</p>
          </div>
          <button
            type="button"
            onClick={() => void loadAlerts()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-800 px-3.5 py-2 text-sm font-medium text-zinc-200 transition hover:bg-zinc-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </section>

      {error && <ErrorBanner message={error} />}
      {historyError ? <ErrorBanner message={historyError} /> : <AnalyticsHistoryChart data={history} />}

      <section aria-labelledby="alerts-heading" className="space-y-3" aria-live="polite" aria-busy={loading}>
        <h3 id="alerts-heading" className="text-base font-semibold text-zinc-100">Alert history</h3>
        {alerts.length > 0 ? alerts.map((alert) => (
          <article
            key={alert.id}
            className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 ${
              alert.acknowledged
                ? "border-zinc-800/60 bg-zinc-900/30"
                : "border-amber-500/40 bg-amber-500/10"
            }`}
          >
            <div className="flex min-w-0 items-start gap-3">
              {alert.severity === "critical" || alert.severity === "warning" ? (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-semibold text-zinc-100">{alert.title}</h4>
                  <span className="rounded-full border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[10px] font-medium uppercase text-zinc-400">
                    {alert.severity}
                  </span>
                </div>
                <p className="mt-1 break-words text-sm text-zinc-300">{alert.message}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <time className="text-[11px] font-mono text-zinc-400" dateTime={new Date(alert.timestampMs).toISOString()}>
                {new Date(alert.timestampMs).toLocaleString()}
              </time>
              {!alert.acknowledged && (
                <button
                  type="button"
                  onClick={() => void acknowledge(alert.id)}
                  disabled={pendingIds.has(alert.id)}
                  className="rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700 disabled:cursor-wait disabled:opacity-50"
                >
                  {pendingIds.has(alert.id) ? "Saving…" : "Acknowledge"}
                </button>
              )}
            </div>
          </article>
        )) : (
          <div className="rounded-xl border border-dashed border-zinc-800 px-4 py-12 text-center text-sm text-zinc-400">
            {error ? "Alerts could not be loaded." : "No system alerts recorded."}
          </div>
        )}
      </section>
    </div>
  );
}
