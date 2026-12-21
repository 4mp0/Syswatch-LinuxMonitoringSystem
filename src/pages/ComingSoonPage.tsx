import { ArrowLeft } from "lucide-react";
import { findNavEntry, milestoneLabel, type RouteId } from "../app/navigation";
import { useAppStore } from "../stores/useAppStore";

interface ComingSoonPageProps {
  route: RouteId;
}

/** Honest placeholder for navigation destinations whose module is not implemented yet. */
export function ComingSoonPage({ route }: ComingSoonPageProps) {
  const navigate = useAppStore((state) => state.navigate);
  const entry = findNavEntry(route);

  if (!entry) {
    return (
      <div className="mx-auto max-w-xl pt-12 text-center sm:pt-16">
        <h2 className="text-xl font-semibold text-zinc-100">Page not found</h2>
        <p className="mt-2 text-sm text-zinc-400">This route is not part of SysWatch.</p>
        <button
          type="button"
          onClick={() => navigate("overview")}
          className="mt-6 inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Overview
        </button>
      </div>
    );
  }

  const { item } = entry;
  const Icon = item.icon;

  return (
    <div className="mx-auto max-w-xl pt-12 text-center sm:pt-16">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900">
        <Icon className="h-6 w-6 text-emerald-400" aria-hidden="true" />
      </div>
      <h2 className="mt-5 text-xl font-semibold text-zinc-100">{item.label}</h2>
      <p className="mt-2 text-sm text-zinc-400">{item.summary}</p>
      <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/70 px-3 py-1 text-xs font-medium text-zinc-300">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
        Planned for {milestoneLabel(item.milestone)}
      </div>
      <p className="mt-6 text-xs leading-relaxed text-zinc-400">
        This module is not part of the current build. SysWatch ships one milestone at a time, and every
        completed module reports real data from the Linux system — never placeholders.
      </p>
      <button
        type="button"
        onClick={() => navigate("overview")}
        className="mt-6 inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-300 transition-colors hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Overview
      </button>
    </div>
  );
}
