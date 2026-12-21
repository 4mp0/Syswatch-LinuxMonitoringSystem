import { describe, expect, it } from "vitest";
import { formatEpochSeconds, formatUptime } from "./format";

describe("formatUptime", () => {
  it("formats seconds", () => {
    expect(formatUptime(0)).toBe("0s");
    expect(formatUptime(45)).toBe("45s");
  });

  it("formats minutes and seconds", () => {
    expect(formatUptime(125)).toBe("2m 5s");
  });

  it("formats hours, minutes and seconds", () => {
    expect(formatUptime(3_600 + 120 + 7)).toBe("1h 2m 7s");
  });

  it("formats days, hours and minutes", () => {
    expect(formatUptime(2 * 86_400 + 3 * 3_600 + 7 * 60 + 59)).toBe("2d 3h 7m");
  });

  it("clamps negative and non-finite input to zero", () => {
    expect(formatUptime(-5)).toBe("0s");
    expect(formatUptime(Number.NaN)).toBe("0s");
    expect(formatUptime(Number.POSITIVE_INFINITY)).toBe("0s");
  });
});

describe("formatEpochSeconds", () => {
  it("formats a positive Unix timestamp in local time", () => {
    expect(formatEpochSeconds(1_700_000_000)).toBe(new Date(1_700_000_000_000).toLocaleString());
  });

  it("returns unknown for missing or non-finite timestamps", () => {
    expect(formatEpochSeconds(0)).toBe("unknown");
    expect(formatEpochSeconds(-1)).toBe("unknown");
    expect(formatEpochSeconds(Number.NaN)).toBe("unknown");
    expect(formatEpochSeconds(Number.POSITIVE_INFINITY)).toBe("unknown");
  });
});
