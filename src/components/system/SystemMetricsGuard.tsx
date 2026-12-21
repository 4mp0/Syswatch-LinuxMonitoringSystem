import type { ReactNode } from "react";
import { useSystemStore } from "../../stores/useSystemStore";
import type { SystemMetrics } from "../../types";
import { ErrorBanner } from "../common/ErrorBanner";
import { PageSkeleton } from "../common/PageSkeleton";

interface SystemMetricsGuardProps {
  children: (metrics: SystemMetrics) => ReactNode;
}

/**
 * Handles the live-feed error and first-sample loading states shared by the
 * system monitoring pages.
 */
export function SystemMetricsGuard({ children }: SystemMetricsGuardProps) {
  const metrics = useSystemStore((state) => state.metrics);
  const feedStatus = useSystemStore((state) => state.feedStatus);
  const feedError = useSystemStore((state) => state.feedError);
  const retryFeed = useSystemStore((state) => state.retryFeed);

  if (feedStatus === "error") {
    return (
      <ErrorBanner
        message={feedError?.message ?? "Live system metrics are unavailable."}
        onRetry={retryFeed}
      />
    );
  }

  if (!metrics) {
    return <PageSkeleton />;
  }

  return <>{children(metrics)}</>;
}
