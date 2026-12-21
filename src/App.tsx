import { useEffect, useRef, useState } from "react";
import { findNavEntry } from "./app/navigation";
import { ErrorBoundary } from "./components/common/ErrorBoundary";
import { Sidebar } from "./components/common/Sidebar";
import { TerminalDrawer } from "./components/common/TerminalDrawer";
import { TopBar } from "./components/common/TopBar";
import { useNetworkFeed } from "./hooks/useNetworkFeed";
import { useSystemFeed } from "./hooks/useSystemFeed";
import { AboutPage } from "./pages/AboutPage";
import { AlertsPage } from "./pages/analytics/AlertsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { ComingSoonPage } from "./pages/ComingSoonPage";
import { OverviewPage } from "./pages/OverviewPage";
import { ConnectionsPage } from "./pages/network/ConnectionsPage";
import { InterfacesPage } from "./pages/network/InterfacesPage";
import { RoutingPage } from "./pages/network/RoutingPage";
import { TrafficPage } from "./pages/network/TrafficPage";
import { FirewallPage, ListeningPortsPage } from "./pages/security";
import { CpuPage } from "./pages/system/CpuPage";
import { MemoryPage } from "./pages/system/MemoryPage";
import { ProcessesPage } from "./pages/system/ProcessesPage";
import { SensorsPage } from "./pages/system/SensorsPage";
import { StoragePage } from "./pages/system/StoragePage";
import {
  DnsPage,
  HttpPage,
  PingPage,
  TcpPage,
  TracepathPage,
} from "./pages/diagnostics";
import { useAppStore } from "./stores/useAppStore";
import { healthLabel } from "./utils/health";

function RouteView() {
  const route = useAppStore((state) => state.route);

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

  useEffect(() => {
    if (previousRoute.current === route) {
      return;
    }
    previousRoute.current = route;
    document.getElementById("page-title")?.focus();
  }, [route]);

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
        <main id="main-content" tabIndex={-1} className="flex-1 min-h-0 overflow-y-auto px-6 py-6 focus:outline-none">
          <ErrorBoundary>
            <RouteView />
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
