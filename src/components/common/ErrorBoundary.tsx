import { Component, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import type { RouteId } from "../../app/navigation";
import { useAppStore } from "../../stores/useAppStore";

interface ErrorBoundaryProps {
  children: ReactNode;
  route: RouteId;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

function FallbackPanel() {
  const navigate = useAppStore((state) => state.navigate);
  return (
    <div
      role="alert"
      className="mx-auto flex max-w-xl flex-col items-center gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-center"
    >
      <AlertTriangle className="h-6 w-6 text-rose-400" aria-hidden="true" />
      <h2 className="text-base font-semibold text-rose-200">This page failed to render</h2>
      <p className="text-sm text-rose-300/80">
        An unexpected interface error occurred. The rest of the application is still running.
      </p>
      <button
        type="button"
        onClick={() => navigate("overview")}
        className="mt-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-sm font-medium text-rose-200 transition-colors hover:bg-rose-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/70"
      >
        Back to Overview
      </button>
    </div>
  );
}

/**
 * Catches render errors inside the routed page so the sidebar and top bar keep
 * working instead of the whole window going blank.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown): void {
    console.error("SysWatch page render failed", error);
  }

  componentDidUpdate(previousProps: ErrorBoundaryProps): void {
    if (previousProps.route !== this.props.route && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return <FallbackPanel />;
    }
    return this.props.children;
  }
}
