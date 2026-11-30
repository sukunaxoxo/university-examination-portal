/**
 * ApiError type and helpers that normalise DRF error responses into user-facing messages.
 */
import type { ApiErrorBody } from "@/types/api";

/** Normalised error for every failed request, mock or live. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, string[]>;
  readonly requestId: string | null;
  constructor(status: number, code: string, message: string, details: Record<string, string[]> = {}, requestId: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

export async function normalizeResponseError(res: Response): Promise<ApiError> {
  let body: Partial<ApiErrorBody> | null = null;
  try { body = (await res.json()) as Partial<ApiErrorBody>; } catch { body = null; }
  const err = body?.error;
  if (err) return new ApiError(res.status, err.code, err.message, err.details ?? {}, err.request_id ?? null);
  return new ApiError(res.status, defaultCode(res.status), defaultMessage(res.status));
}

export function defaultCode(status: number): string {
  if (status === 0) return "NETWORK_ERROR";
  return ({ 400: "VALIDATION_ERROR", 401: "NOT_AUTHENTICATED", 403: "PERMISSION_DENIED", 404: "NOT_FOUND", 409: "CONFLICT", 429: "RATE_LIMITED" } as Record<number, string>)[status] ?? "SERVER_ERROR";
}

export function defaultMessage(status: number): string {
  if (status === 0) return "We couldn't reach the examination server. Check your connection and try again.";
  if (status === 401) return "Your session has ended. Please sign in again.";
  if (status === 403) return "You don't have permission to do this.";
  if (status === 404) return "We couldn't find what you were looking for.";
  if (status === 409) return "This action conflicts with the current state of the record.";
  if (status === 429) return "Too many attempts. Please wait a minute and try again.";
  if (status >= 500) return "Something went wrong on the server. Please try again shortly.";
  return "The request could not be processed.";
}

/** User-facing message for any thrown value. Never exposes stack traces. */
export function errorMessage(e: unknown): string {
  if (isApiError(e)) return e.message;
  return "Something unexpected happened. Please try again.";
}
