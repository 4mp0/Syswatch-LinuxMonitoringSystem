import { Route, RefreshCw, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { PageSkeleton } from "../../components/common/PageSkeleton";
import { listRoutingTable } from "../../services/backend";
import type { RouteInfo } from "../../types";

export function RoutingPage() {
  const [routes, setRoutes] = useState<RouteInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");

  const loadRoutes = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listRoutingTable();
      setRoutes(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load routing table.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRoutes();
  }, []);

  const filtered = routes.filter(
    (r) =>
      r.destination.toLowerCase().includes(filter.toLowerCase()) ||
      r.gateway.toLowerCase().includes(filter.toLowerCase()) ||
      r.iface.toLowerCase().includes(filter.toLowerCase()),
  );

  if (loading && routes.length === 0) {
    return <PageSkeleton />;
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <Route className="h-3.5 w-3.5" aria-hidden="true" />
              Network & Security Visibility
            </div>
            <h2 className="mt-1 text-2xl font-semibold text-zinc-50">Routing Table</h2>
            <p className="mt-1 text-sm text-zinc-400">
              Active IPv4 and IPv6 routing table entries, gateways, and interface bindings.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadRoutes()}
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
            placeholder="Filter by destination, gateway, or interface..."
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900/50 pl-9 pr-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <div className="text-xs text-zinc-400">
          Showing <span className="font-semibold text-zinc-200">{filtered.length}</span> of {routes.length} routes
        </div>
      </div>

      <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400 bg-zinc-900/80">
                <th className="py-3 px-4 font-semibold">Destination</th>
                <th className="py-3 px-4 font-semibold">Gateway</th>
                <th className="py-3 px-4 font-semibold">Interface</th>
                <th className="py-3 px-4 font-semibold">Metric</th>
                <th className="py-3 px-4 font-semibold">Flags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 font-mono">
              {filtered.length > 0 ? (
                filtered.map((r, idx) => (
                  <tr key={idx} className="hover:bg-zinc-800/30 transition-colors">
                    <td className="py-3 px-4 text-emerald-300 font-semibold">{r.destination}</td>
                    <td className="py-3 px-4 text-zinc-200">{r.gateway}</td>
                    <td className="py-3 px-4 text-zinc-300">{r.iface}</td>
                    <td className="py-3 px-4 text-zinc-400">{r.metric}</td>
                    <td className="py-3 px-4 text-zinc-400">{r.flags}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-sm text-zinc-500">
                    No routes found matching the filter.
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
