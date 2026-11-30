// In-browser mock database. Persisted to sessionStorage so attempts resume after refresh (mock mode only).
import { appConfig } from "@/config/appConfig";
import { ApiError, defaultMessage } from "@/lib/api/errors";
import { buildSeed, type MockDb } from "./data";

const KEY = "uep.mockdb.v1";
const SESSION_KEY = "uep.mock.session";
let db: MockDb | null = null;

export function getDb(): MockDb {
  if (db) return db;
  if (typeof window !== "undefined") {
    try {
      const raw = window.sessionStorage.getItem(KEY);
      if (raw) { db = JSON.parse(raw) as MockDb; return db; }
    } catch { /* fall through to fresh seed */ }
  }
  db = buildSeed(new Date());
  return db;
}

export function saveDb() {
  if (db && typeof window !== "undefined") {
    try { window.sessionStorage.setItem(KEY, JSON.stringify(db)); } catch { /* storage full: keep in memory */ }
  }
}

export function resetDb() {
  db = buildSeed(new Date());
  saveDb();
}

export const mockSession = {
  get(): string | null { return typeof window === "undefined" ? null : window.sessionStorage.getItem(SESSION_KEY); },
  set(id: string) { window.sessionStorage.setItem(SESSION_KEY, id); },
  clear() { window.sessionStorage.removeItem(SESSION_KEY); },
};

/** Development controls for simulating failures. */
export const mockControl = { failNext: null as number | null };

let counter = 0;
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(16)}-4000-8000-${(++counter).toString().padStart(12, "0")}`;

/** Wrap a mock handler: simulated latency, controlled failures, deep-cloned results. */
export async function mock<T>(fn: (db: MockDb) => T, opts: { mutate?: boolean } = {}): Promise<T> {
  await new Promise((r) => setTimeout(r, appConfig.mockLatencyMs * (0.6 + Math.random() * 0.8)));
  if (mockControl.failNext !== null) {
    const status = mockControl.failNext;
    mockControl.failNext = null;
    throw new ApiError(status, status === 0 ? "NETWORK_ERROR" : "SIMULATED_ERROR", defaultMessage(status), {}, status >= 500 ? "req_mock_5f3a" : null);
  }
  const out = fn(getDb());
  if (opts.mutate) saveDb();
  return structuredClone(out);
}

export function fail(status: number, code: string, message?: string, details?: Record<string, string[]>): never {
  throw new ApiError(status, code, message ?? defaultMessage(status), details ?? {});
}

export function currentUserId(): string {
  const id = mockSession.get();
  if (!id) fail(401, "NOT_AUTHENTICATED");
  return id;
}
