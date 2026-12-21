import { ShieldCheck, RefreshCw, CheckCircle2, Shield } from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { PageSkeleton } from "../../components/common/PageSkeleton";
import { firewallStatus } from "../../services/backend";
import type { FirewallStatus } from "../../types";

export function FirewallPage() {
  const [status, setStatus] = useState<FirewallStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await firewallStatus();
      setStatus(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load firewall status.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  if (loading && !status) {
    return <PageSkeleton />;
  }

  const isRestricted = status?.rulesetSummary.includes("Requires root privileges");

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Network & Security Visibility
            </div>
            <h2 className="mt-1 text-2xl font-semibold text-zinc-50">Firewall Status</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Read-only visibility into nftables firewall backend and ruleset configuration.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-800 px-3.5 py-2 text-sm font-medium text-zinc-200 transition hover:bg-zinc-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </section>

      {error && <ErrorBanner message={error} />}

      {status && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5">
              <div className="flex items-center gap-2">
                {status.active ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Shield className="h-5 w-5 text-sky-400" aria-hidden="true" />
                )}
                <h3 className="font-semibold text-zinc-100">Firewall Backend</h3>
              </div>
              <p className="mt-2 text-sm font-mono text-zinc-300 capitalize">{status.backend}</p>
              <p className="mt-1 text-xs text-zinc-500">
                {status.active
                  ? "Firewall service ruleset loaded successfully."
                  : isRestricted
                  ? "SysWatch runs unprivileged by design (unprivileged monitoring model)."
                  : "Firewall inactive or unavailable."}
              </p>
            </div>

            <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5">
              <h3 className="font-semibold text-zinc-100">Status Summary</h3>
              <p className="mt-2 text-sm font-mono text-zinc-300">{status.rulesetSummary}</p>
            </div>
          </div>

          {status.error && (
            <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg p-3 font-mono">
              {status.error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
