/**
 * Date, number, duration and label formatters (IST, en-IN).
 */
import { appConfig } from "@/config/appConfig";

const tz = appConfig.timezone;
const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: tz });
const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz });
const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "2-digit", month: "long", year: "numeric", timeZone: tz });

/** DD MMM YYYY in Asia/Kolkata. */
export const fmtDate = (iso: string | null | undefined) => (iso ? dateFmt.format(new Date(iso)) : "—");
export const fmtTime = (iso: string | null | undefined) => (iso ? timeFmt.format(new Date(iso)) : "—");
export const fmtDateTime = (iso: string | null | undefined) => (iso ? `${fmtDate(iso)}, ${fmtTime(iso)}` : "—");
export const fmtLongDay = (d: Date) => dayFmt.format(d);
export const fmtPct = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `${n.toFixed(1)}%`);
export const titleCase = (s: string) => s.toLowerCase().split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
export const initials = (name: string) => name.replace(/^(Dr\.|Prof\.)\s+/, "").split(/\s+/).map((p) => p[0] ?? "").join("").slice(0, 2).toUpperCase();

export function fmtDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

export function relativeDay(iso: string, now = new Date()): string {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: tz });
  const a = fmt.format(new Date(iso)), b = fmt.format(now), y = fmt.format(new Date(now.getTime() - 864e5));
  if (a === b) return "Today";
  if (a === y) return "Yesterday";
  return fmtDate(iso);
}

export function gradeFor(pct: number): string {
  if (pct >= 90) return "O"; if (pct >= 80) return "A+"; if (pct >= 70) return "A"; if (pct >= 60) return "B+"; if (pct >= 50) return "B"; if (pct >= 40) return "C"; return "F";
}
