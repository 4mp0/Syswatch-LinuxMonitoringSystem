import type { BackendErrorShape } from "../types";

/** Error raised when a Rust command fails or the IPC layer is unreachable. */
export class BackendError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "BackendError";
    this.code = code;
  }
}

function isBackendErrorShape(value: unknown): value is BackendErrorShape {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Partial<BackendErrorShape>;
  return typeof candidate.code === "string" && typeof candidate.message === "string";
}

/** Converts anything thrown by `invoke` into a typed BackendError. */
export function normalizeBackendError(error: unknown): BackendError {
  if (error instanceof BackendError) {
    return error;
  }
  if (isBackendErrorShape(error)) {
    return new BackendError(error.code, error.message);
  }
  if (error instanceof Error) {
    return new BackendError("unexpected_error", error.message);
  }
  if (typeof error === "string") {
    return new BackendError("unexpected_error", error);
  }
  return new BackendError("unexpected_error", "An unknown backend error occurred.");
}
