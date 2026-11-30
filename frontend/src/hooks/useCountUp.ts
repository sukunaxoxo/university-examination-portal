/**
 * Animated number count-up for stat cards (respects reduced motion).
 */
import { useEffect, useRef, useState } from "react";

/** Counts up once on first display; respects reduced motion. */
export function useCountUp(target: number, duration = 700) {
  const [value, setValue] = useState(target);
  const done = useRef(false);
  useEffect(() => {
    if (done.current) { setValue(target); return; }
    done.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || target === 0) { setValue(target); return; }
    let raf = 0; const start = performance.now();
    const tick = (t: number) => { const p = Math.min(1, (t - start) / duration); setValue(Math.round(target * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(tick); };
    setValue(0); raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}
