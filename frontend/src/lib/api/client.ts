// The single HTTP client used by every live service. Components never call fetch directly.
import { appConfig } from "@/config/appConfig";
import { ApiError, defaultMessage, normalizeResponseError } from "./errors";
import type { ListParams } from "@/types/api";

type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
interface RequestOptions { params?: ListParams | undefined; body?: unknown; signal?: AbortSignal | undefined; skipRefresh?: boolean }

const SAFE = new Set<Method>(["GET"]);
let refreshing: Promise<boolean> | null = null;

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m?.[1] ? decodeURIComponent(m[1]) : null;
}

export function buildUrl(path: string, params?: ListParams): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  // On SSR/server functions, prefer Vercel's runtime service binding (BACKEND_URL) when present.
  const serverOrigin =
    typeof window === "undefined" && typeof process !== "undefined"
      ? process.env?.["BACKEND_URL"]?.replace(/\/$/, "")
      : undefined;
  const base = serverOrigin ? `${serverOrigin}/api/v1` : appConfig.apiBaseUrl;
  const url = `${base}${cleanPath}`;
  if (!params) return url;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "" && v !== "ALL") qs.set(k, String(v));
  const s = qs.toString();
  return s ? `${url}?${s}` : url;
}

async function refreshSession(): Promise<boolean> {
  // Share one refresh between concurrent 401s to avoid refresh storms and loops.
  refreshing ??= fetch(buildUrl("/auth/token/refresh/"), { method: "POST", credentials: "include", headers: csrfHeaders() })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => { setTimeout(() => { refreshing = null; }, 0); });
  return refreshing;
}

function csrfHeaders(): Record<string, string> {
  const token = readCookie("csrftoken");
  return token ? { "X-CSRFToken": token } : {};
}

export async function request<T>(method: Method, path: string, opts: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (!SAFE.has(method)) Object.assign(headers, csrfHeaders());
  let res: Response;
  try {
    res = await fetch(buildUrl(path, opts.params), {
      method, headers, credentials: "include", body: opts.body !== undefined ? JSON.stringify(opts.body) : null, signal: opts.signal ?? null,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new ApiError(0, "NETWORK_ERROR", defaultMessage(0));
  }
  if (res.status === 401 && !opts.skipRefresh && !path.startsWith("/auth/login")) {
    if (await refreshSession()) return request<T>(method, path, { ...opts, skipRefresh: true });
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("uep:session-expired"));
  }
  if (!res.ok) throw await normalizeResponseError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string, params?: ListParams, signal?: AbortSignal) => request<T>("GET", path, { params, signal }),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, { body: body ?? {} }),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, { body }),
  del: <T>(path: string) => request<T>("DELETE", path),
};
