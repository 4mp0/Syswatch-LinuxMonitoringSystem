// @vitest-environment jsdom
import { act, lazy } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "./ErrorBoundary";
import { initialAppState, useAppStore } from "../../stores/useAppStore";

const RejectedPage = lazy(() => Promise.reject(new Error("lazy chunk failed")));

function RoutedBoundary() {
  const route = useAppStore((state) => state.route);
  return (
    <ErrorBoundary route={route}>
      {route === "overview" ? <div>Overview recovered</div> : <RejectedPage />}
    </ErrorBoundary>
  );
}

let container: HTMLDivElement;
let root: Root | null = null;

beforeEach(() => {
  useAppStore.setState({ ...initialAppState, route: "about" });
  vi.spyOn(console, "error").mockImplementation(() => {});
  container = document.createElement("div");
  document.body.appendChild(container);
});

afterEach(async () => {
  if (root) {
    await act(async () => {
      root?.unmount();
    });
    root = null;
  }
  container.remove();
  useAppStore.setState(initialAppState);
  vi.restoreAllMocks();
});

describe("ErrorBoundary", () => {
  it("recovers to Overview after a lazy page import rejects", async () => {
    await act(async () => {
      root = createRoot(container);
      root.render(<RoutedBoundary />);
      await Promise.resolve();
    });

    await vi.waitFor(() => {
      expect(container.querySelector('[role="alert"]')).not.toBeNull();
    });

    const backButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Back to Overview"),
    );
    expect(backButton).toBeDefined();

    await act(async () => {
      backButton?.click();
    });

    expect(container.textContent).toContain("Overview recovered");
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(useAppStore.getState().route).toBe("overview");
  });
});
