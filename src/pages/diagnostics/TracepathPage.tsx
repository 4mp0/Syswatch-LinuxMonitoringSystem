import { useState } from "react";
import { Waypoints, Play, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { tracepathTarget } from "../../services/backend";
import type { TracepathResult } from "../../types";
import { ErrorBanner } from "../../components/common/ErrorBanner";

export function TracepathPage() {
  const [target, setTarget] = useState("1.1.1.1");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TracepathResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target.trim()) return;

    setLoading(true);
    setError(null);
    try {
      const res = await tracepathTarget(target.trim());
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tracepath execution failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
          <Waypoints className="h-3.5 w-3.5" aria-hidden="true" />
          Network Diagnostics
        </div>
        <h2 className="mt-1 text-2xl font-semibold text-zinc-50">Tracepath Route Diagnostics</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Trace the network route hops and round-trip times to a remote destination.
        </p>
      </section>

      <form onSubmit={handleRun} className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label htmlFor="tracepath-target" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Target Hostname or IP
            </label>
            <input
              id="tracepath-target"
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder="e.g., 1.1.1.1"
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
              required
            />
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-500/20 border border-emerald-500/30 px-4 py-2 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/30 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              Trace Route
            </button>
          </div>
        </div>
      </form>

      {error && <ErrorBanner message={error} />}

      {result && (
        <section aria-label="Tracepath results" className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {result.success ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-amber-400" aria-hidden="true" />
              )}
              <h3 className="font-semibold text-zinc-100">
                Route Trace to {result.target}
              </h3>
            </div>
            <span
              className={`rounded-full border px-2 py-0.5 text-xs font-medium ${
                result.success
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-rose-500/30 bg-rose-500/10 text-rose-300"
              }`}
            >
              {result.success ? `${result.hops.length} hops traced` : "Failed / Incomplete"}
            </span>
          </div>

          {result.error && (
            <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg p-3">
              {result.error}
            </p>
          )}

          {result.hops.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-400">
                    <th className="py-2.5 px-3 font-semibold">Hop</th>
                    <th className="py-2.5 px-3 font-semibold">Host / IP</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Round-Trip Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60 font-mono">
                  {result.hops.map((hop) => (
                    <tr key={hop.hopNumber} className="hover:bg-zinc-800/30">
                      <td className="py-2.5 px-3 text-zinc-400">#{hop.hopNumber}</td>
                      <td className="py-2.5 px-3 text-zinc-200">{hop.ip ?? hop.host}</td>
                      <td className="py-2.5 px-3 text-right text-emerald-300">
                        {hop.rttMs !== null ? `${hop.rttMs.toFixed(1)} ms` : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-zinc-800 px-4 py-8 text-center text-sm text-zinc-400">
              No hops were recorded. Ensure `tracepath` is installed on the host system.
            </div>
          )}
        </section>
      )}
    </div>
  );
}
