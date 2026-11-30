/**
 * Client-side filter/sort/paginate helpers for lists.
 */
import type { ListParams, Paginated } from "@/types/api";

export const PAGE_SIZE = 10;

/** Shared search/filter/sort/paginate helper used by mock services (mirrors DRF behaviour). */
export function paginate<T>(rows: T[], params: ListParams = {}): Paginated<T> {
  const page = Math.max(1, Number(params.page ?? 1));
  const size = Number(params.page_size ?? PAGE_SIZE);
  const start = (page - 1) * size;
  return { count: rows.length, next: start + size < rows.length ? `?page=${page + 1}` : null, previous: page > 1 ? `?page=${page - 1}` : null, results: rows.slice(start, start + size) };
}

export function matches(search: string | undefined, ...fields: (string | null | undefined)[]): boolean {
  if (!search) return true;
  const q = search.trim().toLowerCase();
  return fields.some((f) => (f ?? "").toLowerCase().includes(q));
}

export function eq(filter: unknown, value: unknown): boolean {
  return filter === undefined || filter === "" || filter === "ALL" || filter === value;
}

export function sortBy<T>(rows: T[], ordering: string | undefined, getters: Record<string, (r: T) => string | number>): T[] {
  if (!ordering) return rows;
  const desc = ordering.startsWith("-");
  const g = getters[desc ? ordering.slice(1) : ordering];
  if (!g) return rows;
  return [...rows].sort((a, b) => { const x = g(a), y = g(b); const c = x < y ? -1 : x > y ? 1 : 0; return desc ? -c : c; });
}
