// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { UsageBar } from "./UsageBar";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root | null = null;

async function render(value: number, valueLabel?: string) {
  container = document.createElement("div");
  document.body.appendChild(container);
  await act(async () => {
    root = createRoot(container);
    root.render(<UsageBar label="Disk utilisation" value={value} valueLabel={valueLabel} />);
  });
}

afterEach(async () => {
  if (root) {
    await act(async () => {
      root?.unmount();
    });
    root = null;
  }
  container?.remove();
});

describe("UsageBar", () => {
  it("exposes its value and descriptive label to assistive technology", async () => {
    await render(42.4, "42.4% of 500 GiB used");

    const bar = container.querySelector('[role="progressbar"]');
    expect(bar?.getAttribute("aria-label")).toBe("Disk utilisation");
    expect(bar?.getAttribute("aria-valuemin")).toBe("0");
    expect(bar?.getAttribute("aria-valuemax")).toBe("100");
    expect(bar?.getAttribute("aria-valuenow")).toBe("42");
    expect(bar?.getAttribute("aria-valuetext")).toBe("42.4% of 500 GiB used");
    expect(container.querySelector("[style]")?.getAttribute("style")).toContain("width: 42.4%");
  });

  it("clamps out-of-range values and handles non-finite values safely", async () => {
    await render(140);
    expect(container.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("100");
    expect(container.querySelector("[style]")?.getAttribute("style")).toContain("width: 100%");

    await act(async () => {
      root?.unmount();
      root = null;
      root = createRoot(container);
      root.render(<UsageBar label="Disk utilisation" value={Number.NaN} />);
    });

    expect(container.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow")).toBe("0");
    expect(container.querySelector("[style]")?.getAttribute("style")).toContain("width: 0%");
  });
});
