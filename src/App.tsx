import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { findNavEntry, type RouteId } from "./app/navigation";
import { ErrorBoundary } from "./components/common/ErrorBoundary";
import { Sidebar } from "./components/common/Sidebar";
import { TerminalDrawer } from "./components/common/TerminalDrawer";
import { TopBar } from "./components/common/TopBar";
import { useNetworkFeed } from "./hooks/useNetworkFeed";
import { useSystemFeed } from "./hooks/useSystemFeed";
import { ComingSoonPage } from "./pages/ComingSoonPage";
import { OverviewPage } from "./pages/OverviewPage";
import { useAppStore } from "./stores/useAppStore";
import { healthLabel } from "./utils/health";

const CpuPage = lazy(() =>
  import("./pages/system/CpuPage").then(({ CpuPage }) => ({ default: CpuPage })),
);
const MemoryPage = lazy(() =>
  import("./pages/system/MemoryPage").then(({ MemoryPage }) => ({ default: MemoryPage })),
);
const StoragePage = lazy(() =>
  import("./pages/system/StoragePage").then(({ StoragePage }) => ({ default: StoragePage })),
);
const ProcessesPage = lazy(() =>
  import("./pages/system/ProcessesPage").then(({ ProcessesPage }) => ({ default: ProcessesPage })),
);
const SensorsPage = lazy(() =>
  import("./pages/system/SensorsPage").then(({ SensorsPage }) => ({ default: SensorsPage })),
);
const GuardianPage = lazy(() =>
  import("./pages/system/GuardianPage").then(({ GuardianPage }) => ({ default: GuardianPage })),
);
const InterfacesPage = lazy(() =>
  import("./pages/network/InterfacesPage").then(({ InterfacesPage }) => ({ default: InterfacesPage })),
);
const TrafficPage = lazy(() =>
  import("./pages/network/TrafficPage").then(({ TrafficPage }) => ({ default: TrafficPage })),
);
const ConnectionsPage = lazy(() =>
  import("./pages/network/ConnectionsPage").then(({ ConnectionsPage }) => ({ default: ConnectionsPage })),
);
const RoutingPage = lazy(() =>
  import("./pages/network/RoutingPage").then(({ RoutingPage }) => ({ default: RoutingPage })),
);
const ListeningPortsPage = lazy(() =>
  import("./pages/security").then(({ ListeningPortsPage }) => ({ default: ListeningPortsPage })),
);
const FirewallPage = lazy(() =>
  import("./pages/security").then(({ FirewallPage }) => ({ default: FirewallPage })),
);
const AlertsPage = lazy(() =>
  import("./pages/analytics/AlertsPage").then(({ AlertsPage }) => ({ default: AlertsPage })),
);
const SettingsPage = lazy(() =>
  import("./pages/SettingsPage").then(({ SettingsPage }) => ({ default: SettingsPage })),
);
const PingPage = lazy(() =>
  import("./pages/diagnostics").then(({ PingPage }) => ({ default: PingPage })),
);
const DnsPage = lazy(() =>
  import("./pages/diagnostics").then(({ DnsPage }) => ({ default: DnsPage })),
);
const TcpPage = lazy(() =>
  import("./pages/diagnostics").then(({ TcpPage }) => ({ default: TcpPage })),
);
const HttpPage = lazy(() =>
  import("./pages/diagnostics").then(({ HttpPage }) => ({ default: HttpPage })),
);
const TracepathPage = lazy(() =>
  import("./pages/diagnostics").then(({ TracepathPage }) => ({ default: TracepathPage })),
);
const AboutPage = lazy(() =>
  import("./pages/AboutPage").then(({ AboutPage }) => ({ default: AboutPage })),
);

function PageLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading page"
      className="space-y-5"
    >
      <span className="sr-only">Loading page…</span>
      <div className="animate-pulse space-y-4 motion-reduce:animate-none" aria-hidden="true">
        <div className="h-28 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-28 rounded-xl border border-zinc-800/80 bg-zinc-900/50" />
          ))}
        </div>
      </div>
    </div>
  );
}

function RouteContent({ route }: { route: ReturnType<typeof useAppStore.getState>["route"] }) {
  switch (route) {
    case "overview":
      return <OverviewPage />;
    case "system.cpu":
      return <CpuPage />;
    case "system.memory":
      return <MemoryPage />;
    case "system.storage":
      return <StoragePage />;
    case "system.processes":
      return <ProcessesPage />;
    case "system.sensors":
      return <SensorsPage />;
    case "system.guardian":
      return <GuardianPage />;
    case "network.interfaces":
      return <InterfacesPage />;
    case "network.traffic":
      return <TrafficPage />;
    case "network.connections":
      return <ConnectionsPage />;
    case "network.routing":
      return <RoutingPage />;
    case "security.ports":
      return <ListeningPortsPage />;
    case "security.firewall":
      return <FirewallPage />;
    case "analytics.alerts":
      return <AlertsPage />;
    case "settings":
      return <SettingsPage />;
    case "diagnostics.ping":
      return <PingPage />;
    case "diagnostics.dns":
      return <DnsPage />;
    case "diagnostics.tcp":
      return <TcpPage />;
    case "diagnostics.http":
      return <HttpPage />;
    case "diagnostics.tracepath":
      return <TracepathPage />;
    case "about":
      return <AboutPage />;
    default:
      return <ComingSoonPage route={route} />;
  }
}

function RouteReadySignal({ route, onReady }: { route: RouteId; onReady: (route: RouteId) => void }) {
  useEffect(() => onReady(route), [onReady, route]);
  return null;
}

function RouteView({ onReady }: { onReady: (route: RouteId) => void }) {
  const route = useAppStore((state) => state.route);

  return (
    <Suspense fallback={<PageLoadingFallback />}>
      <div data-route-ready={route}>
        <RouteContent route={route} />
        <RouteReadySignal route={route} onReady={onReady} />
      </div>
    </Suspense>
  );
}

function describeBackend(status: string, health: ReturnType<typeof useAppStore.getState>["health"]) {
  if (status === "error") {
    return "Backend unreachable";
  }
  if (status === "ready" && health) {
    return healthLabel(health.status);
  }
  if (status === "loading") {
    return "Connecting to backend";
  }
  return "";
}

export default function App() {
  const bootstrap = useAppStore((state) => state.bootstrap);
  const route = useAppStore((state) => state.route);
  const status = useAppStore((state) => state.status);
  const health = useAppStore((state) => state.health);
  const pageLabel = findNavEntry(route)?.item.label ?? "SysWatch";
  const previousRoute = useRef(route);
  const pendingFocusRoute = useRef<RouteId | null>(null);

  const [terminalOpen, setTerminalOpen] = useState(false);

  useSystemFeed();
  useNetworkFeed();

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "`") {
        e.preventDefault();
        setTerminalOpen((prev) => !prev);
      } else if (e.key === "Escape" && terminalOpen) {
        setTerminalOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [terminalOpen]);

  // Client-side routing has no URL: keep the window title in sync and move
  // focus to the page heading so assistive tech announces the new view.
  useEffect(() => {
    document.title = pageLabel === "SysWatch" ? "SysWatch" : `${pageLabel} — SysWatch`;
  }, [pageLabel]);

  useLayoutEffect(() => {
    if (previousRoute.current === route) {
      return;
    }
    previousRoute.current = route;
    pendingFocusRoute.current = route;
  }, [route]);

  const focusReadyRoute = useCallback((readyRoute: RouteId) => {
    if (pendingFocusRoute.current !== readyRoute) {
      return;
    }
    pendingFocusRoute.current = null;
    document.getElementById("page-title")?.focus();
  }, []);

  return (
    <div className="flex h-full w-full overflow-hidden bg-zinc-950 text-zinc-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-emerald-500 focus:px-3 focus:py-1.5 focus:text-sm focus:font-medium focus:text-zinc-950"
      >
        Skip to main content
      </a>
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col h-full overflow-hidden">
        <TopBar onToggleTerminal={() => setTerminalOpen((prev) => !prev)} terminalOpen={terminalOpen} />
        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 min-h-0 overflow-y-auto px-6 py-6 focus:outline-none">
          <ErrorBoundary route={route}>
            <RouteView onReady={focusReadyRoute} />
          </ErrorBoundary>
        </main>
        <TerminalDrawer isOpen={terminalOpen} onClose={() => setTerminalOpen(false)} />
      </div>
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {describeBackend(status, health)}
      </div>
    </div>
  );
}
