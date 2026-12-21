import { useEffect, useRef } from "react";
import { NAVIGATION, milestoneLabel } from "../../app/navigation";
import { useAppStore } from "../../stores/useAppStore";
import { Logo } from "./Logo";

const ITEM_BASE =
  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/70";
const ITEM_ACTIVE = "bg-emerald-500/10 font-medium text-emerald-300 ring-1 ring-inset ring-emerald-500/25";
const ITEM_IDLE = "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100";

export function Sidebar() {
  const route = useAppStore((state) => state.route);
  const navigate = useAppStore((state) => state.navigate);
  const appInfo = useAppStore((state) => state.appInfo);
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    // Keep the selected item visible in the scrollable sidebar after navigation.
    activeItemRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [route]);

  return (
    <aside className="flex h-full w-60 max-[720px]:w-16 shrink-0 flex-col border-r border-zinc-800/80 bg-zinc-950">
      <div className="flex items-center gap-2.5 px-4 pb-3 pt-4 max-[720px]:justify-center max-[720px]:px-2">
        <Logo className="h-8 w-8 shrink-0" />
        <div className="min-w-0 max-[720px]:hidden">
          <div className="text-sm font-semibold tracking-[0.2em] text-zinc-100">SYSWATCH</div>
          <div className="truncate text-[11px] text-zinc-400">System &amp; Network Observability</div>
        </div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-2" aria-label="Primary">
        {NAVIGATION.map((section) => {
          const headingId = section.label ? `nav-section-${section.id}` : undefined;
          return (
            <div
              key={section.id}
              role={section.label ? "group" : undefined}
              aria-labelledby={headingId}
            >
              {section.label ? (
                <div
                  id={headingId}
                  className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-400 max-[720px]:sr-only"
                >
                  {section.label}
                </div>
              ) : null}
              <ul className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.id === route;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        ref={active ? activeItemRef : undefined}
                        onClick={() => navigate(item.id)}
                        aria-current={active ? "page" : undefined}
                        title={item.label}
                       className={`${ITEM_BASE} ${active ? ITEM_ACTIVE : ITEM_IDLE} max-[720px]:justify-center max-[720px]:px-1`}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate max-[720px]:sr-only">{item.label}</span>
                        {!item.available ? (
                          <>
                            <span
                              className="ml-auto rounded border border-zinc-800 bg-zinc-900 px-1 text-[11px] font-medium text-zinc-400 max-[720px]:hidden"
                              aria-hidden="true"
                            >
                              {item.milestone}
                            </span>
                            <span className="sr-only">, planned for {milestoneLabel(item.milestone)}</span>
                          </>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-zinc-800/80 px-4 py-3 max-[720px]:hidden">
        <div className="flex items-center justify-between text-[11px] text-zinc-400">
          <span>Version</span>
          <span
            className="font-mono text-zinc-400"
            title={appInfo ? undefined : "Version unavailable — backend unreachable"}
          >
            {appInfo?.version ?? "—"}
          </span>
        </div>
      </div>
    </aside>
  );
}
