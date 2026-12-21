import { useState } from "react";
import { ArrowLeftRight, Play, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { tcpTest } from "../../services/backend";
import type { TcpResult } from "../../types";
import { ErrorBanner } from "../../components/common/ErrorBanner";

export function TcpPage() {
  const [host, setHost] = useState("1.1.1.1");
  const [port, setPort] = useState("443");
  const [timeoutSecs, setTimeoutSecs] = useState("3");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TcpResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!host.trim()) return;

    setLoading(true);
    setError(null);
    try {
      const parsedPort = Number.parseInt(port, 10);
      const parsedTimeout = Number.parseInt(timeoutSecs, 10);
      const res = await tcpTest(
        host.trim(),
        Number.isFinite(parsedPort) ? parsedPort : 443,
        Number.isFinite(parsedTimeout) ? parsedTimeout : 3,
      );
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "TCP test failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
          <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
          Network Diagnostics
        </div>
        <h2 className="mt-1 text-2xl font-semibold text-zinc-50">TCP Connectivity Test</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Test TCP port reachability, connection duration, and timeouts against a target host.
        </p>
      </section>

      <form onSubmit={handleRun} className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label htmlFor="tcp-host" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Host / IP Address
            </label>
            <input
              id="tcp-host"
              type="text"
              value={host}
              onChange={(e) => setHost(e.target.value)}
              placeholder="e.g., 1.1.1.1"
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label htmlFor="tcp-port" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Port
            </label>
            <input
              id="tcp-port"
              type="number"
              min="1"
              max="65535"
              value={port}
              onChange={(e) => setPort(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label htmlFor="tcp-timeout" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Timeout (s)
            </label>
            <input
              id="tcp-timeout"
              type="number"
              min="1"
              max="15"
              value={timeoutSecs}
              onChange={(e) => setTimeoutSecs(e.target.value)}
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
            Test Connection
          </button>
        </div>
      </form>

      {error && <ErrorBanner message={error} />}

      {result && (
        <section aria-label="TCP test results" className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {result.success ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-amber-400" aria-hidden="true" />
              )}
              <h3 className="font-semibold text-zinc-100">
                TCP Result for {result.host}:{result.port}
              </h3>
            </div>
            <span
              className={`rounded-full border px-2 py-0.5 text-xs font-medium ${
                result.success
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-300"
              }`}
            >
              {result.success ? `Connected (${result.durationMs} ms)` : "Connection Refused / Timeout"}
            </span>
          </div>

          {result.error && (
            <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg p-3">
              {result.error}
            </p>
          )}

          <dl className="grid gap-4 sm:grid-cols-2 text-xs">
            <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
              <dt className="uppercase tracking-wider text-zinc-400">Connection Status</dt>
              <dd className="mt-1 font-mono text-base font-semibold text-zinc-100">
                {result.success ? "Open" : "Closed / Unreachable"}
              </dd>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
              <dt className="uppercase tracking-wider text-zinc-400">Round-Trip Duration</dt>
              <dd className="mt-1 font-mono text-base font-semibold text-zinc-100">
                {result.durationMs} ms
              </dd>
            </div>
          </dl>
        </section>
      )}
    </div>
  );
}
