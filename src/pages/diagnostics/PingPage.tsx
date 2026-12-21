import { useState } from "react";
import { Radio, Play, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { pingTarget } from "../../services/backend";
import type { PingResult } from "../../types";
import { ErrorBanner } from "../../components/common/ErrorBanner";

export function PingPage() {
  const [target, setTarget] = useState("1.1.1.1");
  const [count, setCount] = useState("4");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PingResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target.trim()) return;

    setLoading(true);
    setError(null);
    try {
      const parsedCount = Number.parseInt(count, 10);
      const res = await pingTarget(target.trim(), Number.isFinite(parsedCount) ? parsedCount : 4);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ping execution failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
          <Radio className="h-3.5 w-3.5" aria-hidden="true" />
          Network Diagnostics
        </div>
        <h2 className="mt-1 text-2xl font-semibold text-zinc-50">Ping Reachability</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Measure ICMP round-trip latency, packet loss, and reachability to a remote host or IP.
        </p>
      </section>

      <form onSubmit={handleRun} className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label htmlFor="ping-target" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Target Hostname or IP
            </label>
            <input
              id="ping-target"
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="e.g., 1.1.1.1 or archlinux.org"
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label htmlFor="ping-count" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Packet Count
            </label>
            <input
              id="ping-count"
              type="number"
              min="1"
              max="10"
              value={count}
              onChange={(e) => setCount(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>
        <div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500/20 border border-emerald-500/30 px-4 py-2 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/30 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Run Ping Test
          </button>
        </div>
      </form>

      {error && <ErrorBanner message={error} />}

      {result && (
        <section aria-label="Ping results" className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {result.success ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-amber-400" aria-hidden="true" />
              )}
              <h3 className="font-semibold text-zinc-100">
                Results for {result.target}
              </h3>
            </div>
            <span
              className={`rounded-full border px-2 py-0.5 text-xs font-medium ${
                result.success
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-300"
              }`}
            >
              {result.success ? "Success" : "Failed / Unreachable"}
            </span>
          </div>

          {result.error && (
            <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg p-3">
              {result.error}
            </p>
          )}

          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
              <dt className="uppercase tracking-wider text-zinc-400">Packet Loss</dt>
              <dd className="mt-1 font-mono text-base font-semibold text-zinc-100">
                {result.packetLossPercent.toFixed(1)}%
              </dd>
              <dd className="mt-0.5 text-zinc-500">
                {result.received} of {result.transmitted} received
              </dd>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
              <dt className="uppercase tracking-wider text-zinc-400">Minimum RTT</dt>
              <dd className="mt-1 font-mono text-base font-semibold text-zinc-100">
                {result.minRttMs !== null ? `${result.minRttMs.toFixed(1)} ms` : "—"}
              </dd>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
              <dt className="uppercase tracking-wider text-zinc-400">Average RTT</dt>
              <dd className="mt-1 font-mono text-base font-semibold text-zinc-100">
                {result.avgRttMs !== null ? `${result.avgRttMs.toFixed(1)} ms` : "—"}
              </dd>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
              <dt className="uppercase tracking-wider text-zinc-400">Maximum RTT</dt>
              <dd className="mt-1 font-mono text-base font-semibold text-zinc-100">
                {result.maxRttMs !== null ? `${result.maxRttMs.toFixed(1)} ms` : "—"}
              </dd>
            </div>
          </dl>

          {result.rttsMs.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                Individual Response Times
              </h4>
              <div className="flex flex-wrap gap-2">
                {result.rttsMs.map((rtt, idx) => (
                  <span
                    key={idx}
                    className="rounded-md border border-zinc-800 bg-zinc-950 px-2.5 py-1 font-mono text-xs text-zinc-200"
                  >
                    #{idx + 1}: {rtt.toFixed(1)} ms
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
