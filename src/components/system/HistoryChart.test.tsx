// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { HistoryPoint } from "../../types";

vi.mock("recharts", () => ({
  Area: () => null,
  AreaChart: ({ children }: { children?: unknown }) => children ?? null,
  CartesianGrid: () => null,
  ResponsiveContainer: ({ children }: { children?: unknown }) => children ?? null,
  Tooltip: () => null,
  XAxis: () => null,
  YAxis: () => null,
}));

import { HistoryChart } from "./HistoryChart";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root | null = null;

async function render(node: React.ReactNode) {
  container = document.createElement("div");
  document.body.appendChild(container);
  await act(async () => {
    root = createRoot(container);
    root.render(node);
  });
}

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  root = null;
  container?.remove();
});

describe("HistoryChart", () => {
  it("shows an empty message before samples exist", async () => {
    await render(<HistoryChart data={[]} label="CPU utilisation" color="#34d399" />);
    expect(container.textContent).toContain("Collecting history");
    expect(container.querySelector('[role="img"]')).toBeNull();
  });

  it("exposes an accessible summary of the series", async () => {
    const data: HistoryPoint[] = [
      { timestampMs: 1, value: 10 },
      { timestampMs: 2, value: 55.5 },
      { timestampMs: 3, value: 30 },
    ];
    await render(<HistoryChart data={data} label="CPU utilisation" color="#34d399" />);

    const chart = container.querySelector('[role="img"]');
    expect(chart).not.toBeNull();
    expect(chart?.getAttribute("aria-label")).toBe(
      "CPU utilisation history over 3 samples. Latest 30.0%, minimum 10.0%, maximum 55.5%.",
    );
    expect(container.querySelector(".sr-only")?.textContent).toContain(
      "CPU utilisation history over 3 samples",
    );
  });
});
