import { describe, expect, it } from "vitest";
import { BackendError, normalizeBackendError } from "./errors";

describe("normalizeBackendError", () => {
  it("passes through an existing BackendError unchanged", () => {
    const original = new BackendError("system_info_error", "cannot read /proc/uptime");
    expect(normalizeBackendError(original)).toBe(original);
  });

  it("preserves code and message from structured backend errors", () => {
    const error = normalizeBackendError({
      code: "system_info_error",
      message: "failed to read system information",
    });

    expect(error).toBeInstanceOf(BackendError);
    expect(error.code).toBe("system_info_error");
    expect(error.message).toBe("failed to read system information");
  });

  it("maps plain Error instances to unexpected_error", () => {
    const error = normalizeBackendError(new Error("ipc unavailable"));
    expect(error.code).toBe("unexpected_error");
    expect(error.message).toBe("ipc unavailable");
  });

  it("maps string rejections to unexpected_error", () => {
    const error = normalizeBackendError("raw failure");
    expect(error.code).toBe("unexpected_error");
    expect(error.message).toBe("raw failure");
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["number", 42],
    ["array", ["code", "message"]],
    ["object missing message", { code: "only_code" }],
    ["object missing code", { message: "only_message" }],
  ])("maps %s to the generic unknown error", (_label, value) => {
    const error = normalizeBackendError(value);
    expect(error.code).toBe("unexpected_error");
    expect(error.message).toBe("An unknown backend error occurred.");
  });
});
