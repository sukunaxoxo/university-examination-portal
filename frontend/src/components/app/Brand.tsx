/**
 * University logo mark and wordmark.
 */
import { Link } from "@tanstack/react-router";
import { institution } from "@/config/appConfig";
import { cn } from "@/lib/utils";

/** Replaceable institutional mark: an abstract crest built from a square, an arc and a rule. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("h-8 w-8 shrink-0", className)}>
      <rect width="32" height="32" rx="6" fill="var(--ink)" />
      <path d="M8 23V13a8 8 0 0 1 16 0v10" fill="none" stroke="var(--lime)" strokeWidth="2.4" />
      <path d="M12 23v-9a4 4 0 0 1 8 0v9" fill="none" stroke="var(--coral)" strokeWidth="2.4" />
      <rect x="6" y="23" width="20" height="2.4" fill="var(--ivory)" />
    </svg>
  );
}

export function Brand({ compact = false, to = "/" }: { compact?: boolean; to?: string }) {
  return (
    <Link to={to} className="group flex min-w-0 items-center gap-2.5 rounded-md">
      <BrandMark />
      <span className="min-w-0 leading-tight">
        <span className="block truncate font-display text-[15px] font-semibold text-ink">{institution.name}</span>
        {!compact && <span className="block truncate text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">Examination Portal</span>}
      </span>
    </Link>
  );
}
