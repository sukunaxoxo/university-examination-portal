/**
 * Exam timer driven by the server deadline (not the local clock).
 */
import { useEffect, useState } from "react";

/** Display-only countdown. Exam availability is always decided by the server. */
export function Countdown({ to, label }: { to: string; label: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((new Date(to).getTime() - now) / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const parts: [number, string][] = d > 0 ? [[d, "d"], [h, "h"], [m, "m"]] : [[h, "h"], [m, "m"], [sec, "s"]];
  return (
    <div aria-label={`${label} ${parts.map(([v, u]) => `${v}${u}`).join(" ")}`}>
      <div className="text-[11px] font-semibold uppercase tracking-wider opacity-70">{label}</div>
      <div className="tnum flex gap-2 font-display text-2xl font-semibold">{parts.map(([v, u]) => <span key={u}>{String(v).padStart(2, "0")}<span className="ml-0.5 text-sm opacity-60">{u}</span></span>)}</div>
    </div>
  );
}
