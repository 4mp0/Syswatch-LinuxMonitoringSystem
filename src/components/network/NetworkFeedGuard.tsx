import type { ReactNode } from "react";
import { useNetworkStore } from "../../stores/useNetworkStore";
import type { NetworkSnapshot } from "../../types";
import { ErrorBanner } from "../common/ErrorBanner";
import { PageSkeleton } from "../common/PageSkeleton";

interface NetworkFeedGuardProps {
  children: (snapshot: NetworkSnapshot) => ReactNode;
}

/**
 * Handles the live-feed error and first-sample loading states shared by the
 * network monitoring pages.
 */
export function NetworkFeedGuard({ children }: NetworkFeedGuardProps) {
  const snapshot = useNetworkStore((state) => state.snapshot);
  const feedStatus = useNetworkStore((state) => state.feedStatus);
  const feedError = useNetworkStore((state) => state.feedError);
  const retryFeed = useNetworkStore((state) => state.retryFeed);

  if (feedStatus === "error") {
    return (
      <ErrorBanner
        message={feedError?.message ?? "Live network metrics are unavailable."}
        onRetry={retryFeed}
      />
    );
  }

  if (!snapshot) {
    return <PageSkeleton />;
  }

  return <>{children(snapshot)}</>;
}
