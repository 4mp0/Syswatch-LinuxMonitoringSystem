import { Shield, RefreshCw, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { PageSkeleton } from "../../components/common/PageSkeleton";
import { listListeningPorts } from "../../services/backend";
import type { ListeningPortInfo } from "../../types";

export function ListeningPortsPage() {
  const [ports, setPorts] = useState<ListeningPortInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const loadPorts = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listListeningPorts();
      setPorts(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load listening ports.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPorts();
  }, []);

  const filtered = ports.filter(
    (p) =>
      p.address.toLowerCase().includes(filter.toLowerCase()) ||
      p.port.toString().includes(filter) ||
      p.protocol.toLowerCase().includes(filter.toLowerCase()) ||
      (p.processName && p.processName.toLowerCase().includes(filter.toLowerCase())),
  );

  if (loading && ports.length === 0) {
    return <PageSkeleton />;
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              Network & Security Visibility
            </div>
            <h2 className="mt-1 text-2xl font-semibold text-zinc-50">Listening Ports</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Services and sockets listening on network interfaces.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadPorts()}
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
            placeholder="Filter by address, port, protocol, or process..."
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900/50 pl-9 pr-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div className="text-xs text-zinc-400">
          Showing <span className="font-semibold text-zinc-200">{filtered.length}</span> of {ports.length} listening ports
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400 bg-zinc-900/80">
                <th className="py-3 px-4 font-semibold">Protocol</th>
                <th className="py-3 px-4 font-semibold">Address</th>
                <th className="py-3 px-4 font-semibold">Port</th>
                <th className="py-3 px-4 font-semibold">Process</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 font-mono">
              {filtered.length > 0 ? (
                filtered.map((p, idx) => (
                  <tr key={idx} className="hover:bg-zinc-800/30 transition-colors">
                    <td className="py-3 px-4 text-emerald-300 font-semibold">{p.protocol}</td>
                    <td className="py-3 px-4 text-zinc-200">{p.address}</td>
                    <td className="py-3 px-4 text-zinc-100 font-bold">{p.port}</td>
                    <td className="py-3 px-4 text-zinc-400">
                      {p.processName ? (
                        <span className="text-zinc-200 font-sans font-medium">
                          {p.processName} {p.pid ? `(PID ${p.pid})` : ""}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-sm text-zinc-500">
                    No listening ports found matching the filter.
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
