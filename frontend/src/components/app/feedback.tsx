/**
 * Status UI: loading skeletons, error panels with retry, empty states, status badges, spinner.
 */
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, Inbox, Lock, RefreshCw, SearchX, ServerCrash, WifiOff, Clock, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isApiError } from "@/lib/api/errors";
import { appConfig } from "@/config/appConfig";
import { cn } from "@/lib/utils";

export function EmptyState({ title, description, action, icon, className }: { title: string; description: string; action?: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <div className={cn("rise-in flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card/60 px-6 py-12 text-center", className)}>
      <div className="mb-3 grid h-11 w-11 place-items-center rounded-full bg-muted text-muted-foreground">{icon ?? <Inbox className="h-5 w-5" />}</div>
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function NoResults({ onReset }: { onReset?: () => void }) {
  return <EmptyState icon={<SearchX className="h-5 w-5" />} title="No matching records" description="Nothing matches the current search or filters. Try a different term or clear the filters." action={onReset ? <Button variant="outline" size="sm" onClick={onReset}>Clear filters</Button> : undefined} />;
}

/** Maps any error to the right institutional state, with retry where it can help. */
export function ErrorState({ error, onRetry, compact = false }: { error: unknown; onRetry?: () => void; compact?: boolean }) {
  const status = isApiError(error) ? error.status : -1;
  const map: Record<string, { icon: ReactNode; title: string; text: string }> = {
    "0": { icon: <WifiOff className="h-5 w-5" />, title: "You appear to be offline", text: "We couldn't reach the examination server. Your entered data on this page has been kept." },
    "403": { icon: <Lock className="h-5 w-5" />, title: "No permission", text: "Your account doesn't have access to this record." },
    "404": { icon: <SearchX className="h-5 w-5" />, title: "Not found", text: isApiError(error) ? error.message : "This record doesn't exist." },
    "429": { icon: <Clock className="h-5 w-5" />, title: "Please slow down", text: "Too many requests. Wait a minute, then try again." },
  };
  const m = map[String(status)] ?? { icon: <ServerCrash className="h-5 w-5" />, title: "This section didn't load", text: isApiError(error) && status < 500 && status > 0 ? error.message : "Something went wrong on the server. Please try again shortly." };
  const reqId = isApiError(error) ? error.requestId : null;
  return (
    <div role="alert" className={cn("rise-in flex flex-col items-center rounded-lg border border-border bg-card px-6 text-center", compact ? "py-6" : "py-12")}>
      <div className="mb-3 grid h-11 w-11 place-items-center rounded-full bg-coral/15 text-coral-strong">{m.icon}</div>
      <h3 className="font-display text-lg font-semibold">{m.title}</h3>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{m.text}</p>
      {reqId && <p className="tnum mt-2 text-xs text-muted-foreground">Reference: {reqId}</p>}
      {onRetry && status !== 403 && status !== 404 && <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}><RefreshCw /> Try again</Button>}
    </div>
  );
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card" aria-busy="true" aria-label="Loading">
      <div className="border-b border-border p-3"><Skeleton className="h-4 w-1/3" /></div>
      {Array.from({ length: rows }, (_, i) => (<div key={i} className="flex gap-4 border-b border-border/60 p-3 last:border-0"><Skeleton className="h-4 flex-1" /><Skeleton className="h-4 w-24" /><Skeleton className="h-4 w-16" /></div>))}
    </div>
  );
}
export function CardsSkeleton({ count = 4 }: { count?: number }) {
  return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">{Array.from({ length: count }, (_, i) => <Skeleton key={i} className="h-28 rounded-lg" />)}</div>;
}
export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading page">
      <div className="space-y-2"><Skeleton className="h-8 w-64" /><Skeleton className="h-4 w-96 max-w-full" /></div>
      <CardsSkeleton />
      <div className="grid gap-4 lg:grid-cols-3"><Skeleton className="h-64 rounded-lg lg:col-span-2" /><Skeleton className="h-64 rounded-lg" /></div>
    </div>
  );
}

export function Spinner({ className }: { className?: string }) { return <Loader2 className={cn("h-4 w-4 animate-spin", className)} aria-hidden="true" />; }

export function DemoBadge({ className }: { className?: string }) {
  if (!appConfig.useMockData) return null;
  return <span title="Sample data shown in mock mode" className={cn("inline-flex items-center gap-1 rounded-sm border border-dashed border-slate/40 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground", className)}>Sample data</span>;
}

/** Full-page institutional state used by /access-denied, /session-expired, etc. */
export function StatePanel({ code, title, description, actions, tone = "neutral" }: { code: string; title: string; description: string; actions: ReactNode; tone?: "neutral" | "warning" | "danger" }) {
  return (
    <div className="page-in mx-auto grid max-w-3xl gap-8 px-4 py-16 sm:py-24 md:grid-cols-[auto_1fr] md:items-start">
      <div className={cn("tnum font-display text-7xl font-semibold leading-none sm:text-8xl", tone === "danger" ? "text-coral-strong" : tone === "warning" ? "text-warning" : "text-cobalt")}>{code}</div>
      <div>
        <h1 className="font-display text-3xl font-semibold sm:text-4xl">{title}</h1>
        <p className="mt-3 max-w-prose text-muted-foreground">{description}</p>
        <div className="mt-6 flex flex-wrap gap-2">{actions}</div>
      </div>
    </div>
  );
}

export function AlertBanner({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warning" | "danger" }) {
  return (
    <div role="status" className={cn("flex items-start gap-2 rounded-md border px-3 py-2.5 text-sm", tone === "danger" ? "border-destructive/30 bg-destructive/5 text-destructive" : tone === "warning" ? "border-warning/40 bg-warning/10 text-ink" : "border-cobalt/25 bg-cobalt/5 text-ink")}>
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function HomeLink() { return <Button asChild variant="outline"><Link to="/">Go to portal home</Link></Button>; }
