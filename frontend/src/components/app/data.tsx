/**
 * List helpers: search box, filter selects, data table, pagination, empty states.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { UseQueryResult } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ChevronRight as Sep, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useCountUp } from "@/hooks/useCountUp";
import { useDebounced } from "@/hooks/useDebounced";
import { titleCase } from "@/lib/format";
import { PAGE_SIZE } from "@/lib/listing";
import { cn } from "@/lib/utils";
import { ErrorState, PageSkeleton, Spinner } from "./feedback";

// ---------- Page header & breadcrumbs ----------
export interface Crumb { label: string; to?: string }
export function PageHeader({ title, subtitle, crumbs, actions, eyebrow }: { title: ReactNode; subtitle?: ReactNode; crumbs?: Crumb[]; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <header className="mb-6 space-y-3">
      {crumbs && crumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="no-print">
          <ol className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            {crumbs.map((c, i) => (
              <li key={i} className="flex items-center gap-1">
                {c.to ? <Link to={c.to} className="hover:text-foreground hover:underline">{c.label}</Link> : <span aria-current="page" className="text-foreground">{c.label}</span>}
                {i < crumbs.length - 1 && <Sep className="h-3 w-3" aria-hidden="true" />}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0 xl:flex-1">
          {eyebrow && <div className="mb-1 text-xs font-semibold uppercase tracking-[0.14em] text-role">{eyebrow}</div>}
          <h1 className="font-display text-2xl font-semibold leading-tight sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {actions && <div className="no-print flex flex-wrap gap-2 xl:justify-end">{actions}</div>}
      </div>
    </header>
  );
}

// ---------- Status chips ----------
const CHIP: Record<string, string> = {
  UPCOMING: "bg-cobalt/10 text-cobalt border-cobalt/20", SCHEDULED: "bg-cobalt/10 text-cobalt border-cobalt/20", AVAILABLE: "bg-lime/60 text-ink border-lime", LIVE: "bg-lime/60 text-ink border-lime",
  IN_PROGRESS: "bg-warning/15 text-ink border-warning/40", COMPLETED: "bg-muted text-ink border-border", SUBMITTED: "bg-muted text-ink border-border", AUTO_SUBMITTED: "bg-muted text-ink border-border",
  EVALUATED: "bg-ink/5 text-ink border-ink/15", PUBLISHED: "bg-success/12 text-success border-success/30", CANCELLED: "bg-destructive/10 text-destructive border-destructive/25",
  DRAFT: "bg-secondary text-muted-foreground border-border", PENDING: "bg-warning/15 text-ink border-warning/40", AWAITING_PUBLICATION: "bg-warning/15 text-ink border-warning/40", WITHHELD: "bg-destructive/10 text-destructive border-destructive/25",
  ACTIVE: "bg-success/12 text-success border-success/30", SUSPENDED: "bg-destructive/10 text-destructive border-destructive/25", DEACTIVATED: "bg-secondary text-muted-foreground border-border", ARCHIVED: "bg-secondary text-muted-foreground border-border", INACTIVE: "bg-secondary text-muted-foreground border-border",
  NOT_STARTED: "bg-secondary text-muted-foreground border-border", URGENT: "bg-coral/15 text-coral-strong border-coral/30", IMPORTANT: "bg-warning/15 text-ink border-warning/40", NORMAL: "bg-secondary text-muted-foreground border-border",
  SUCCESS: "bg-success/12 text-success border-success/30", DENIED: "bg-coral/15 text-coral-strong border-coral/30", FAILED: "bg-destructive/10 text-destructive border-destructive/25", PASS: "bg-success/12 text-success border-success/30", FAIL: "bg-destructive/10 text-destructive border-destructive/25",
  EASY: "bg-lime/40 text-ink border-lime", MEDIUM: "bg-cobalt/10 text-cobalt border-cobalt/20", HARD: "bg-coral/15 text-coral-strong border-coral/30",
};
export function StatusChip({ status, label, className }: { status: string; label?: string; className?: string }) {
  return <span className={cn("inline-flex items-center whitespace-nowrap rounded-sm border px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide transition-colors duration-200", CHIP[status] ?? "bg-muted text-ink border-border", className)}>{label ?? (status === "AWAITING_PUBLICATION" ? "Awaiting publication" : titleCase(status))}</span>;
}

// ---------- Metric card ----------
export function MetricCard({ label, value, hint, accent = false, suffix, index = 0 }: { label: string; value: number; hint?: string; accent?: boolean; suffix?: string; index?: number }) {
  const shown = useCountUp(value);
  return (
    <div className={cn("rise-in relative overflow-hidden rounded-lg border bg-card p-4 shadow-panel", accent ? "border-role/30" : "border-border")} style={{ animationDelay: `${index * 50}ms` }}>
      {accent && <span className="absolute inset-x-0 top-0 h-1 bg-role" aria-hidden="true" />}
      <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="tnum mt-2 font-display text-3xl font-semibold">{shown}{suffix}</div>
      {hint && <div className="mt-1 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function Panel({ title, action, children, className, bodyClassName }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cn("rise-in rounded-lg border border-border bg-card shadow-panel", className)}>
      {(title || action) && <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3"><h2 className="min-w-0 truncate text-sm font-semibold">{title}</h2>{action}</div>}
      <div className={cn("p-4", bodyClassName)}>{children}</div>
    </section>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0"><dt className="text-xs uppercase tracking-wider text-muted-foreground">{label}</dt><dd className="mt-0.5 break-words text-sm font-medium">{children}</dd></div>;
}

// ---------- Toolbar ----------
export function SearchInput({ value, onChange, placeholder = "Search", label = "Search" }: { value: string; onChange: (v: string) => void; placeholder?: string; label?: string }) {
  const [local, setLocal] = useState(value);
  const debounced = useDebounced(local, 250);
  useEffect(() => { if (debounced !== value) onChange(debounced); }, [debounced]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setLocal(value); }, [value]);
  return (
    <div className="relative w-full sm:w-64">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input aria-label={label} value={local} onChange={(e) => setLocal(e.target.value)} placeholder={placeholder} className="h-10 bg-card pl-8 pr-8" />
      {local && <button type="button" aria-label="Clear search" onClick={() => { setLocal(""); onChange(""); }} className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:bg-muted"><X className="h-3.5 w-3.5" /></button>}
    </div>
  );
}

export interface Option { value: string; label: string }
export function FilterSelect({ label, value, onChange, options, allLabel = "All" }: { label: string; value: string; onChange: (v: string) => void; options: Option[]; allLabel?: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="h-10 w-full bg-card sm:w-44"><span className="mr-1 text-muted-foreground">{label}:</span><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="ALL">{allLabel}</SelectItem>
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="no-print mb-4 grid gap-2 sm:flex sm:flex-wrap sm:items-center">{children}</div>;
}

export function SegmentedTabs<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; count?: number }[]; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="no-print mb-4 flex gap-1 overflow-x-auto border-b border-border">
      {options.map((o) => (
        <button key={o.value} role="tab" type="button" aria-selected={value === o.value} onClick={() => onChange(o.value)} className={cn("relative -mb-px min-h-11 shrink-0 whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors", value === o.value ? "border-role text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
          {o.label}{o.count !== undefined && <span className="tnum ml-1.5 rounded bg-muted px-1.5 text-xs">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ---------- Pagination ----------
export function Pagination({ page, count, pageSize = PAGE_SIZE, onPage }: { page: number; count: number; pageSize?: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(count / pageSize));
  if (count === 0) return null;
  return (
    <nav aria-label="Pagination" className="no-print mt-4 flex items-center justify-between gap-3 text-sm">
      <span className="tnum text-muted-foreground">{(page - 1) * pageSize + 1}–{Math.min(count, page * pageSize)} of {count}</span>
      <div className="flex items-center gap-1">
        <Button variant="outline" size="icon" className="h-10 w-10" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft /></Button>
        <span className="tnum px-2">Page {page} of {pages}</span>
        <Button variant="outline" size="icon" className="h-10 w-10" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight /></Button>
      </div>
    </nav>
  );
}

// ---------- Responsive data table ----------
export interface Column<T> { key: string; header: string; cell: (row: T) => ReactNode; className?: string; mobile?: boolean }
export function DataTable<T>({ rows, columns, rowKey, caption, mobileTitle, onRowClick, fetching }: { rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string; caption: string; mobileTitle?: (r: T) => ReactNode; onRowClick?: (r: T) => void; fetching?: boolean }) {
  return (
    <div className={cn("transition-opacity duration-200", fetching && "opacity-60")}>
      <div className="hidden overflow-x-auto rounded-lg border border-border bg-card shadow-panel md:block">
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead><tr className="border-b border-border bg-secondary/60 text-left">{columns.map((c) => <th key={c.key} scope="col" className={cn("whitespace-nowrap px-3 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground", c.className)}>{c.header}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={rowKey(r)} onClick={onRowClick ? () => onRowClick(r) : undefined} className={cn("border-b border-border/60 transition-colors last:border-0 hover:bg-role-soft/60", onRowClick && "cursor-pointer")}>
                {columns.map((c) => <td key={c.key} className={cn("px-3 py-2.5 align-middle", c.className)}>{c.cell(r)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-2 md:hidden" aria-label={caption}>
        {rows.map((r) => (
          <li key={rowKey(r)} className="rounded-lg border border-border bg-card p-3 shadow-panel">
            {mobileTitle && <div className="mb-2 min-w-0 font-medium">{mobileTitle(r)}</div>}
            <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
              {columns.filter((c) => c.mobile !== false).map((c) => <div key={c.key} className="min-w-0"><dt className="text-[11px] uppercase tracking-wider text-muted-foreground">{c.header}</dt><dd className="mt-0.5 min-w-0 break-words text-sm">{c.cell(r)}</dd></div>)}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- Confirm dialog ----------
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel = "Confirm", destructive = false, pending = false, onConfirm, children }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description: ReactNode; confirmLabel?: string; destructive?: boolean; pending?: boolean; onConfirm: () => void; children?: ReactNode }) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-h-[90vh] overflow-y-auto">
        <AlertDialogHeader><AlertDialogTitle className="font-display text-xl">{title}</AlertDialogTitle><AlertDialogDescription asChild><div className="text-sm text-muted-foreground">{description}</div></AlertDialogDescription></AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction disabled={pending} onClick={(e) => { e.preventDefault(); onConfirm(); }} className={cn(destructive && "bg-destructive text-destructive-foreground hover:bg-destructive/90")}>{pending && <Spinner />}{confirmLabel}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ---------- Query boundary ----------
export function QueryView<T>({ query, children, skeleton }: { query: UseQueryResult<T>; children: (data: T) => ReactNode; skeleton?: ReactNode }) {
  if (query.isPending) return <>{skeleton ?? <PageSkeleton />}</>;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return <>{children(query.data)}</>;
}
