import type { ReactNode } from "react";
import { useAppStore } from "../../stores/useAppStore";
import type { AppInfo, HealthStatus } from "../../types";
import { ErrorBanner } from "./ErrorBanner";
import { PageSkeleton } from "./PageSkeleton";

interface PageGuardProps {
  children: (data: { appInfo: AppInfo; health: HealthStatus | null }) => ReactNode;
}

/**
 * Handles the loading and error states shared by every page that needs
 * backend data, and only renders its children once bootstrap has succeeded.
 */
export function PageGuard({ children }: PageGuardProps) {
  const status = useAppStore((state) => state.status);
  const error = useAppStore((state) => state.error);
  const appInfo = useAppStore((state) => state.appInfo);
  const health = useAppStore((state) => state.health);
  const bootstrap = useAppStore((state) => state.bootstrap);

  if (status === "error") {
    return (
      <ErrorBanner
        message={error?.message ?? "The backend did not respond."}
        onRetry={() => void bootstrap()}
      />
    );
  }

  if (status !== "ready" || !appInfo) {
    return <PageSkeleton />;
  }

  return <>{children({ appInfo, health })}</>;
}
