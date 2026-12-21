import type { HealthStatus } from "../types";

/** User-facing label for a backend health level, shared by the status pill and About page. */
export function healthLabel(status: HealthStatus["status"]): string {
  switch (status) {
    case "ok":
      return "Backend online";
    case "degraded":
      return "Backend degraded";
    case "unhealthy":
      return "Backend unhealthy";
  }
}
