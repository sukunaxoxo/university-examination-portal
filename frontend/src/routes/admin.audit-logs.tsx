/**
 * URL /admin/audit-logs — searchable audit trail.
 */
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { DataTable, FilterSelect, PageHeader, Pagination, SearchInput, StatusChip, Toolbar } from "@/components/app/data";
import { ErrorState, NoResults, TableSkeleton } from "@/components/app/feedback";
import { adminService } from "@/services/adminService";
import type { AuditLog } from "@/types/api";
import { exportCsv } from "@/lib/exportCsv";
import { fmtDateTime, titleCase } from "@/lib/format";

export const Route = createFileRoute("/admin/audit-logs")({ component: Page });

function Page() {
  const [f, setF] = useState({ search: "", actor_role: "ALL", outcome: "ALL", target_type: "ALL", date_from: "", date_to: "" }); const [page, setPage] = useState(1);
  const [open, setOpen] = useState<AuditLog | null>(null);
  const set = (k: keyof typeof f) => (v: string) => { setF((x) => ({ ...x, [k]: v })); setPage(1); };
  const q = useQuery({ queryKey: ["admin", "audit", f, page], queryFn: () => adminService.auditLogs({ ...f, page }), placeholderData: keepPreviousData });
  return (
    <>
      <PageHeader title="Audit logs" subtitle="Read-only record of security-relevant actions. Secrets, passwords, tokens and answer payloads are never logged." crumbs={[{ label: "Overview", to: "/admin/dashboard" }, { label: "Audit logs" }]}
        actions={q.data && q.data.results.length > 0 ? <Button variant="outline" onClick={() => exportCsv("audit-log-page.csv", q.data.results.map((l) => ({ timestamp: l.timestamp, actor: l.actor.full_name, role: l.actor_role, action: l.action, target_type: l.target_type, target: l.target_label, outcome: l.outcome, ip: l.ip_address })))}><Download /> Export page</Button> : undefined} />
      <Toolbar>
        <SearchInput value={f.search} onChange={set("search")} placeholder="Actor, action, target or IP" />
        <FilterSelect label="Role" value={f.actor_role} onChange={set("actor_role")} options={["STUDENT", "FACULTY", "ADMIN", "SYSTEM"].map((r) => ({ value: r, label: titleCase(r) }))} />
        <FilterSelect label="Target" value={f.target_type} onChange={set("target_type")} options={["User", "Examination", "Attempt", "Question", "Announcement", "Settings", "AdminPortal"].map((t) => ({ value: t, label: t }))} />
        <FilterSelect label="Outcome" value={f.outcome} onChange={set("outcome")} options={["SUCCESS", "DENIED", "FAILED"].map((r) => ({ value: r, label: titleCase(r) }))} />
        <label className="flex h-10 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm"><span className="text-muted-foreground">From</span><input type="date" value={f.date_from} onChange={(e) => set("date_from")(e.target.value)} className="tnum bg-transparent outline-hidden" aria-label="From date" /></label>
        <label className="flex h-10 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm"><span className="text-muted-foreground">To</span><input type="date" value={f.date_to} onChange={(e) => set("date_to")(e.target.value)} className="tnum bg-transparent outline-hidden" aria-label="To date" /></label>
      </Toolbar>
      {q.isPending ? <TableSkeleton rows={10} /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.results.length === 0 ? <NoResults onReset={() => setF({ search: "", actor_role: "ALL", outcome: "ALL", target_type: "ALL", date_from: "", date_to: "" })} /> : (
        <>
          <DataTable caption="Audit events" rows={q.data.results} rowKey={(r) => r.id} fetching={q.isFetching} onRowClick={setOpen} mobileTitle={(r) => <code className="text-xs">{r.action}</code>} columns={[
            { key: "t", header: "Timestamp", cell: (r) => <span className="tnum whitespace-nowrap text-xs">{fmtDateTime(r.timestamp)}</span> },
            { key: "a", header: "Actor", cell: (r) => r.actor.full_name },
            { key: "r", header: "Role", cell: (r) => <span className="text-xs">{titleCase(r.actor_role)}</span> },
            { key: "ac", header: "Action", mobile: false, cell: (r) => <code className="text-xs">{r.action}</code> },
            { key: "tg", header: "Target", cell: (r) => <span className="line-clamp-1 text-xs">{r.target_type} · {r.target_label}</span> },
            { key: "o", header: "Outcome", cell: (r) => <StatusChip status={r.outcome} /> },
            { key: "m", header: "Metadata", cell: (r) => <span className="text-xs text-muted-foreground">{Object.keys(r.metadata).length} fields</span> },
          ]} />
          <Pagination page={page} count={q.data.count} pageSize={15} onPage={setPage} />
        </>
      )}
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md" data-role="admin">
          {open && <>
            <SheetHeader><SheetTitle className="font-display">Audit event</SheetTitle><SheetDescription><code>{open.action}</code></SheetDescription></SheetHeader>
            <dl className="mt-4 space-y-3 px-4 text-sm">
              {([["Timestamp", fmtDateTime(open.timestamp)], ["Actor", `${open.actor.full_name} (${titleCase(open.actor_role)})`], ["Target", `${open.target_type} · ${open.target_label}`], ["Outcome", open.outcome], ["IP address", open.ip_address ?? "Not recorded"]] as const).map(([k, v]) => <div key={k}><dt className="text-xs uppercase tracking-wider text-muted-foreground">{k}</dt><dd className="tnum break-words">{v}</dd></div>)}
              <div><dt className="text-xs uppercase tracking-wider text-muted-foreground">Metadata</dt><dd><pre className="mt-1 overflow-x-auto rounded-md bg-muted p-3 text-xs">{JSON.stringify(open.metadata, null, 2)}</pre></dd></div>
            </dl>
          </>}
        </SheetContent>
      </Sheet>
    </>
  );
}
