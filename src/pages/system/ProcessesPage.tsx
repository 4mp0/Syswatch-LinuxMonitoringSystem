import { ArrowDown, ArrowUp, ListTree, RefreshCw, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Card } from "../../components/common/Card";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { PageSkeleton } from "../../components/common/PageSkeleton";
import { useProcessesPolling } from "../../hooks/useProcessesPolling";
import { useSystemStore } from "../../stores/useSystemStore";
import type { ProcessesSnapshot, ProcessInfo } from "../../types";
import { formatUptime } from "../../utils/format";
import {
  defaultSortDirection,
  filterAndSortProcesses,
  formatBytes,
  formatPercent,
  formatTimestampClock,
  processStatusTone,
  type ProcessSort,
  type ProcessSortKey,
} from "../../utils/system";

interface SortHeaderProps {
  label: string;
  column: ProcessSortKey;
  sort: ProcessSort;
  onSort: (column: ProcessSortKey) => void;
  align?: "left" | "right";
}

function SortHeader({ label, column, sort, onSort, align = "left" }: SortHeaderProps) {
  const active = sort.key === column;
  const ariaSort = active ? (sort.direction === "asc" ? "ascending" : "descending") : "none";

  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={`px-3 py-2 ${align === "right" ? "text-right" : "text-left"}`}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        title={`Sort by ${label}`}
        className={`inline-flex items-center gap-1 rounded text-[11px] font-semibold uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 ${
          active ? "text-emerald-300" : "text-zinc-400 hover:text-zinc-200"
        }`}
      >
        {label}
        {active ? (
          sort.direction === "asc" ? (
            <ArrowUp className="h-3 w-3" aria-hidden="true" />
          ) : (
            <ArrowDown className="h-3 w-3" aria-hidden="true" />
          )
        ) : null}
      </button>
    </th>
  );
}

function parentLabel(process: ProcessInfo): string {
  if (process.parentPid === null) {
    return "—";
  }
  return process.parentName
    ? `${process.parentName} (${process.parentPid})`
    : `PID ${process.parentPid}`;
}

function ProcessesContent({
  snapshot,
  loading,
  onRefresh,
}: {
  snapshot: ProcessesSnapshot;
  loading: boolean;
  onRefresh: () => void;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ProcessSort>({ key: "cpu", direction: "desc" });

  const visible = useMemo(
    () => filterAndSortProcesses(snapshot.processes, query, sort),
    [snapshot.processes, query, sort],
  );

  function toggleSort(column: ProcessSortKey) {
    setSort((current) =>
      current.key === column
        ? { key: column, direction: current.direction === "asc" ? "desc" : "asc" }
        : { key: column, direction: defaultSortDirection(column) },
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-800/80 bg-zinc-900/60 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
              <ListTree className="h-3.5 w-3.5" aria-hidden="true" />
              Process explorer
            </div>
            <h2 className="mt-1 text-2xl font-semibold text-zinc-50">
              {snapshot.totalCount.toLocaleString()} {snapshot.totalCount === 1 ? "process" : "processes"}
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              Updated {formatTimestampClock(snapshot.timestampMs)} · refreshes every 2 seconds while this page is open
            </p>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`}
              aria-hidden="true"
            />
            {loading ? "Refreshing…" : "Refresh now"}
          </button>
        </div>
      </section>

      <Card
        title="Processes"
        icon={<ListTree className="h-3.5 w-3.5" aria-hidden="true" />}
        action={
          <span className="text-xs text-zinc-400">
            Showing {visible.length.toLocaleString()} of {snapshot.totalCount.toLocaleString()}
          </span>
        }
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <label htmlFor="process-filter" className="sr-only">
              Filter processes
            </label>
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
            <input
              id="process-filter"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Filter by name, PID or parent…"
              autoComplete="off"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 py-1.5 pl-8 pr-3 text-sm text-zinc-100 placeholder:text-zinc-400 focus:border-emerald-500/60 focus:outline-none focus:ring-2 focus:ring-emerald-400/30"
            />
          </div>
          <span className="text-xs text-zinc-400">
            CPU % is per logical core and can exceed 100% for multi-threaded processes.
          </span>
        </div>

        <p className="mt-4 text-xs text-zinc-400 sm:hidden">
          Scroll horizontally to view all process columns.
        </p>
        <div
          role="region"
          aria-label="Processes table; scroll horizontally to view all columns"
          aria-busy={loading}
          tabIndex={0}
          className="mt-2 overflow-x-auto rounded-lg border border-zinc-800/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
        >
          <table className="w-full min-w-[780px] border-collapse text-left text-sm">
            <caption className="sr-only">
              Running processes sorted by {sort.key} {sort.direction === "asc" ? "ascending" : "descending"}
            </caption>
            <thead className="bg-zinc-950/60">
              <tr>
                <SortHeader
                  label="PID"
                  column="pid"
                  sort={sort}
                  onSort={toggleSort}
                  align="right"
                />
                <SortHeader label="Name" column="name" sort={sort} onSort={toggleSort} />
                <SortHeader
                  label="CPU %"
                  column="cpu"
                  sort={sort}
                  onSort={toggleSort}
                  align="right"
                />
                <SortHeader
                  label="Memory"
                  column="memory"
                  sort={sort}
                  onSort={toggleSort}
                  align="right"
                />
                <SortHeader label="State" column="status" sort={sort} onSort={toggleSort} />
                <th
                  scope="col"
                  className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
                >
                  Parent
                </th>
                <th
                  scope="col"
                  className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
                >
                  Runtime
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-8 text-center text-sm text-zinc-400">
                    {query.trim() ? (
                      <div className="flex flex-col items-center gap-2">
                        <span>No processes match “{query.trim()}”.</span>
                        <button
                          type="button"
                          onClick={() => setQuery("")}
                          className="rounded px-2 py-1 font-medium text-emerald-300 transition-colors hover:text-emerald-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
                        >
                          Clear filter
                        </button>
                      </div>
                    ) : (
                      "No processes were reported."
                    )}
                  </td>
                </tr>
              ) : (
                visible.map((process) => (
                  <tr
                    key={process.pid}
                    className="border-t border-zinc-800/60 hover:bg-zinc-800/30"
                  >
                    <td className="px-3 py-2 text-right font-mono text-xs tabular-nums text-zinc-400">
                      {process.pid}
                    </td>
                    <td className="max-w-[260px] px-3 py-2">
                      <div className="truncate font-medium text-zinc-200" title={process.name}>
                        {process.name}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-xs tabular-nums text-zinc-200">
                      {formatPercent(process.cpuUsagePercent)}
                    </td>
                    <td className="px-3 py-2 text-right font-mono text-xs tabular-nums text-zinc-200">
                      <div title={`${process.memoryBytes} bytes resident`}>
                        {formatBytes(process.memoryBytes)}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        {formatPercent(process.memoryPercent)}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${processStatusTone(process.status)}`}
                      >
                        {process.status}
                      </span>
                    </td>
                    <td className="max-w-[200px] truncate px-3 py-2 text-xs text-zinc-300" title={parentLabel(process)}>
                      {parentLabel(process)}
                    </td>
                    <td className="px-3 py-2 font-mono text-xs tabular-nums text-zinc-400">
                      {formatUptime(process.runTimeSeconds)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function ProcessesPage() {
  useProcessesPolling();

  const snapshot = useSystemStore((state) => state.processes);
  const status = useSystemStore((state) => state.processesStatus);
  const error = useSystemStore((state) => state.processesError);
  const loadProcesses = useSystemStore((state) => state.loadProcesses);

  if (status === "error") {
    return (
      <ErrorBanner
        message={error?.message ?? "The process list could not be read."}
        onRetry={() => void loadProcesses()}
      />
    );
  }

  if (!snapshot) {
    return <PageSkeleton />;
  }

  return (
    <ProcessesContent
      snapshot={snapshot}
      loading={status === "loading"}
      onRefresh={() => void loadProcesses()}
    />
  );
}
