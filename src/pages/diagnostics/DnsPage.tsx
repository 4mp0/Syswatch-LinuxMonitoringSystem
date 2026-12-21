import { useState } from "react";
import { Globe, Play, Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import { dnsLookup } from "../../services/backend";
import type { DnsResult } from "../../types";
import { ErrorBanner } from "../../components/common/ErrorBanner";

const RECORD_TYPES = ["A", "AAAA", "MX", "NS", "TXT", "CNAME", "PTR"];

export function DnsPage() {
  const [query, setQuery] = useState("archlinux.org");
  const [recordType, setRecordType] = useState("A");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DnsResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setLoading(true);
    setError(null);
    try {
      const res = await dnsLookup(query.trim(), recordType);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "DNS lookup failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
          <Globe className="h-3.5 w-3.5" aria-hidden="true" />
          Network Diagnostics
        </div>
        <h2 className="mt-1 text-2xl font-semibold text-zinc-50">DNS Lookup</h2>
        <p className="mt-1 text-sm text-zinc-400">
          Query DNS records (A, AAAA, MX, NS, TXT, CNAME, PTR) using the system resolver.
        </p>
      </section>

      <form onSubmit={handleRun} className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label htmlFor="dns-query" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Query Hostname or IP
            </label>
            <input
              id="dns-query"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g., archlinux.org"
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-600 focus:border-emerald-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label htmlFor="dns-type" className="block text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Record Type
            </label>
            <select
              id="dns-type"
              value={recordType}
              onChange={(e) => setRecordType(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
            >
              {RECORD_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500/20 border border-emerald-500/30 px-4 py-2 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/30 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Execute Lookup
          </button>
        </div>
      </form>

      {error && <ErrorBanner message={error} />}

      {result && (
        <section aria-label="DNS results" className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {result.success ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-amber-400" aria-hidden="true" />
              )}
              <h3 className="font-semibold text-zinc-100">
                {result.queryType} Records for {result.query}
              </h3>
            </div>
            <div className="flex items-center gap-3 text-xs text-zinc-400">
              <span>{result.durationMs} ms</span>
              <span
                className={`rounded-full border px-2 py-0.5 font-medium ${
                  result.success
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-rose-500/30 bg-rose-500/10 text-rose-300"
                }`}
              >
                {result.success ? `${result.records.length} resolved` : "Failed"}
              </span>
            </div>
          </div>

          {result.error && (
            <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg p-3">
              {result.error}
            </p>
          )}

          {result.records.length > 0 ? (
            <ul className="divide-y divide-zinc-800/80 rounded-lg border border-zinc-800 bg-zinc-950/70">
              {result.records.map((rec, idx) => (
                <li key={idx} className="px-4 py-3 font-mono text-xs text-zinc-200 break-all">
                  {rec}
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-lg border border-dashed border-zinc-800 px-4 py-8 text-center text-sm text-zinc-400">
              No records found for this query.
            </div>
          )}
        </section>
      )}
    </div>
  );
}
