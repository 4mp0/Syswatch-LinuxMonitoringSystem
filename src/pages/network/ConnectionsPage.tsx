import { Cable, RefreshCw, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { PageSkeleton } from "../../components/common/PageSkeleton";
import { listConnections } from "../../services/backend";
import type { ConnectionInfo } from "../../types";

export function ConnectionsPage() {
  const [connections, setConnections] = useState<ConnectionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const loadConnections = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listConnections();
      setConnections(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load active connections.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadConnections();
  }, []);

  const filtered = connections.filter(
    (c) =>
      c.localAddress.toLowerCase().includes(filter.toLowerCase()) ||
      c.remoteAddress.toLowerCase().includes(filter.toLowerCase()) ||
      c.protocol.toLowerCase().includes(filter.toLowerCase()) ||
      c.state.toLowerCase().includes(filter.toLowerCase()) ||
      (c.processName && c.processName.toLowerCase().includes(filter.toLowerCase())),
  );

  if (loading && connections.length === 0) {
    return <PageSkeleton />;
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Cable className="h-3.5 w-3.5" aria-hidden="true" />
              Network & Security Visibility
            </div>
            <h2 className="mt-1 text-2xl font-semibold text-zinc-50">Active Connections</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Active TCP and UDP network connections discovered on the host.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadConnections()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg bg-zinc-800 px-3.5 py-2 text-sm font-medium text-zinc-200 transition hover:bg-zinc-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </section>

      {error && <ErrorBanner message={error} />}

      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" aria-hidden="true" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by IP, port, protocol, state, or process..."
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900/50 pl-9 pr-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div className="text-xs text-zinc-400">
          Showing <span className="font-semibold text-zinc-200">{filtered.length}</span> of {connections.length} connections
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400 bg-zinc-900/80">
                <th className="py-3 px-4 font-semibold">Protocol</th>
                <th className="py-3 px-4 font-semibold">Local Address</th>
                <th className="py-3 px-4 font-semibold">Remote Address</th>
                <th className="py-3 px-4 font-semibold">State</th>
                <th className="py-3 px-4 font-semibold">Process</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 font-mono">
              {filtered.length > 0 ? (
                filtered.map((c, idx) => (
                  <tr key={idx} className="hover:bg-zinc-800/30 transition-colors">
                    <td className="py-3 px-4 text-emerald-300 font-semibold">{c.protocol}</td>
                    <td className="py-3 px-4 text-zinc-200">
                      {c.localAddress}:{c.localPort}
                    </td>
                    <td className="py-3 px-4 text-zinc-300">
                      {c.remoteAddress}:{c.remotePort}
                    </td>
                    <td className="py-3 px-4">
                      <span className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-300">
                        {c.state}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-zinc-400">
                      {c.processName ? (
                        <span className="text-zinc-200 font-sans font-medium">
                          {c.processName} {c.pid ? `(PID ${c.pid})` : ""}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-sm text-zinc-500">
                    No active connections found matching the filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
