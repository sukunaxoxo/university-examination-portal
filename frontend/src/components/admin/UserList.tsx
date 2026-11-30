/**
 * Filterable, paginated user table reused by the admin user pages.
 */
import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, MoreHorizontal, UserPlus, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmDialog, DataTable, FilterSelect, Pagination, SearchInput, StatusChip, Toolbar, type Column } from "@/components/app/data";
import { EmptyState, ErrorState, NoResults, TableSkeleton } from "@/components/app/feedback";
import { adminService } from "@/services/adminService";
import type { ManagedUser, Role } from "@/types/api";
import { errorMessage } from "@/lib/api/errors";
import { fmtDate, fmtDateTime, titleCase } from "@/lib/format";

type Kind = "ALL" | "STUDENT" | "FACULTY";
export function UserList({ kind }: { kind: Kind }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [f, setF] = useState<Record<string, string>>({ search: "", role: "ALL", status: "ALL", department: "ALL", class: "ALL", semester: "ALL", designation: "ALL", created_after: "" });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<{ user: ManagedUser; action: "activate" | "deactivate" } | null>(null);
  const [bulk, setBulk] = useState(false); const [bulkClass, setBulkClass] = useState("");
  const [bulkReport, setBulkReport] = useState<{ name: string; ok: boolean; message: string }[] | null>(null);
  const set = (k: string) => (v: string) => { setF((x) => ({ ...x, [k]: v })); setPage(1); };
  const look = useQuery({ queryKey: ["admin", "lookups"], queryFn: () => adminService.lookups() });
  const params = { ...f, page, created_after: f["created_after"] ? new Date(f["created_after"]).toISOString() : "" };
  const fn = kind === "STUDENT" ? adminService.students : kind === "FACULTY" ? adminService.faculty : adminService.users;
  const q = useQuery({ queryKey: ["admin", "users", kind, params], queryFn: () => fn(params), placeholderData: keepPreviousData });
  const inv = () => qc.invalidateQueries({ queryKey: ["admin"] });
  const status = useMutation({ mutationFn: ({ user, action }: { user: ManagedUser; action: "activate" | "deactivate" }) => adminService[action](user.id), onSuccess: (u) => { toast.success(`${u.full_name} is now ${u.status.toLowerCase()}`); setConfirm(null); void inv(); }, onError: (e) => { toast.error(errorMessage(e)); setConfirm(null); } });
  const assign = useMutation({ mutationFn: () => adminService.bulkAssignClass(selected, bulkClass, "2026-2027"), onSuccess: (r) => { setBulkReport(r); setBulk(false); setSelected([]); void inv(); }, onError: (e) => toast.error(errorMessage(e)) });
  const rows = q.data?.results ?? [];
  const allOn = rows.length > 0 && rows.every((r) => selected.includes(r.id));

  const cols: Column<ManagedUser>[] = [
    ...(kind === "STUDENT" ? [{ key: "sel", header: "Select", mobile: false, cell: (r: ManagedUser) => <Checkbox aria-label={`Select ${r.full_name}`} checked={selected.includes(r.id)} onClick={(e) => e.stopPropagation()} onCheckedChange={(v) => setSelected((s) => (v ? [...s, r.id] : s.filter((x) => x !== r.id)))} /> }] : []),
    { key: "n", header: "Name", mobile: false, cell: (r) => <span className="font-medium">{r.full_name}</span> },
    { key: "e", header: "Email / username", cell: (r) => <span className="break-all text-xs">{r.email}</span> },
    ...(kind === "ALL" ? [{ key: "r", header: "Role", cell: (r: ManagedUser) => titleCase(r.role) }] : []),
    { key: "i", header: kind === "STUDENT" ? "Roll number" : kind === "FACULTY" ? "Employee ID" : "Identifier", cell: (r) => <span className="tnum">{r.identifier}</span> },
    { key: "d", header: kind === "STUDENT" ? "Class" : "Department", cell: (r) => (kind === "STUDENT" ? r.academic_class?.name ?? "—" : r.department?.code ?? "—") },
    ...(kind === "FACULTY" ? [{ key: "ds", header: "Designation", cell: (r: ManagedUser) => r.designation ?? "—" }, { key: "as", header: "Assignments", cell: (r: ManagedUser) => <span className="tnum">{r.assignments.length}</span> }] : []),
    ...(kind === "ALL" ? [{ key: "dc", header: "Department / class", cell: (r: ManagedUser) => [r.department?.code, r.academic_class?.name].filter(Boolean).join(" · ") || "—" }] : []),
    { key: "s", header: "Status", cell: (r) => <StatusChip status={r.status} /> },
    ...(kind !== "STUDENT" ? [{ key: "l", header: "Last login", cell: (r: ManagedUser) => <span className="tnum whitespace-nowrap text-xs">{fmtDateTime(r.last_login)}</span> }] : []),
    { key: "a", header: "Actions", cell: (r) => (
      <DropdownMenu>
        <DropdownMenuTrigger className="grid h-9 w-9 place-items-center rounded-md hover:bg-accent" aria-label={`Actions for ${r.full_name}`} onClick={(e) => e.stopPropagation()}><MoreHorizontal className="h-4 w-4" /></DropdownMenuTrigger>
        <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
          <DropdownMenuItem asChild><Link to="/admin/users/$id" params={{ id: r.id }}>View details</Link></DropdownMenuItem>
          {r.role !== "ADMIN" && (r.status === "ACTIVE" ? <DropdownMenuItem className="text-destructive" onSelect={() => setConfirm({ user: r, action: "deactivate" })}><XCircle /> Deactivate</DropdownMenuItem> : <DropdownMenuItem onSelect={() => setConfirm({ user: r, action: "activate" })}><CheckCircle2 /> {r.status === "PENDING" ? "Approve & activate" : "Activate"}</DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
    ) },
  ];
  const depOpts = (look.data?.departments ?? []).map((d) => ({ value: d.id, label: d.code }));
  const createRole: Exclude<Role, "ADMIN"> = kind === "FACULTY" ? "FACULTY" : "STUDENT";
  return (
    <>
      <Toolbar>
        <SearchInput value={f["search"] ?? ""} onChange={set("search")} placeholder="Name, email or identifier" />
        {kind === "ALL" && <FilterSelect label="Role" value={f["role"] ?? "ALL"} onChange={set("role")} options={["STUDENT", "FACULTY", "ADMIN"].map((r) => ({ value: r, label: titleCase(r) }))} />}
        <FilterSelect label="Status" value={f["status"] ?? "ALL"} onChange={set("status")} options={["ACTIVE", "PENDING", "SUSPENDED", "DEACTIVATED"].map((r) => ({ value: r, label: titleCase(r) }))} />
        <FilterSelect label="Department" value={f["department"] ?? "ALL"} onChange={set("department")} options={depOpts} />
        {kind !== "FACULTY" && <FilterSelect label="Class" value={f["class"] ?? "ALL"} onChange={set("class")} options={(look.data?.classes ?? []).map((c) => ({ value: c.id, label: c.name }))} />}
        {kind === "STUDENT" && <FilterSelect label="Semester" value={f["semester"] ?? "ALL"} onChange={set("semester")} options={[1, 3, 5].map((s) => ({ value: String(s), label: `Semester ${s}` }))} />}
        {kind === "FACULTY" && <FilterSelect label="Designation" value={f["designation"] ?? "ALL"} onChange={set("designation")} options={["Professor", "Associate Professor", "Assistant Professor"].map((d) => ({ value: d, label: d }))} />}
        {kind === "ALL" && <label className="flex h-10 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm"><span className="text-muted-foreground">Created after</span><input type="date" value={f["created_after"]} onChange={(e) => set("created_after")(e.target.value)} className="tnum bg-transparent outline-hidden" aria-label="Created after" /></label>}
        <div className="sm:ml-auto"><Button asChild className="w-full bg-ink text-lime hover:bg-ink/90"><Link to="/admin/users/create" search={{ role: createRole }}><UserPlus /> Create {kind === "ALL" ? "user" : titleCase(kind).toLowerCase()}</Link></Button></div>
      </Toolbar>
      {kind === "STUDENT" && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <label className="flex min-h-10 items-center gap-2"><Checkbox checked={allOn} onCheckedChange={(v) => setSelected(v ? [...new Set([...selected, ...rows.map((r) => r.id)])] : selected.filter((s) => !rows.some((r) => r.id === s)))} aria-label="Select all on this page" /> Select page</label>
          <span className="tnum text-muted-foreground">{selected.length} selected</span>
          <Button size="sm" variant="outline" disabled={!selected.length} onClick={() => setBulk(true)}>Assign class & academic year</Button>
        </div>
      )}
      {bulkReport && (
        <div className="mb-4 rounded-lg border border-border bg-card p-3 text-sm shadow-panel" role="status">
          <div className="flex items-center justify-between"><strong>Bulk assignment report</strong><Button size="sm" variant="ghost" onClick={() => setBulkReport(null)}>Dismiss</Button></div>
          <ul className="mt-2 space-y-1">{bulkReport.map((r, i) => <li key={i} className="flex items-center gap-2">{r.ok ? <CheckCircle2 className="h-4 w-4 text-success" /> : <XCircle className="h-4 w-4 text-destructive" />}<span className="font-medium">{r.name}</span><span className="text-muted-foreground">— {r.message}</span></li>)}</ul>
        </div>
      )}
      {q.isPending ? <TableSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : rows.length === 0 ? (Object.values(f).some((v) => v && v !== "ALL") ? <NoResults onReset={() => setF({ search: "", role: "ALL", status: "ALL", department: "ALL", class: "ALL", semester: "ALL", designation: "ALL", created_after: "" })} /> : <EmptyState title="No users" description="Create accounts to get started." />) : (
        <>
          <DataTable caption="Users" rows={rows} rowKey={(r) => r.id} fetching={q.isFetching} columns={cols} mobileTitle={(r) => <span className="flex items-center gap-2">{kind === "STUDENT" && <Checkbox aria-label={`Select ${r.full_name}`} checked={selected.includes(r.id)} onCheckedChange={(v) => setSelected((s) => (v ? [...s, r.id] : s.filter((x) => x !== r.id)))} />}{r.full_name}</span>} onRowClick={(r) => void navigate({ to: "/admin/users/$id", params: { id: r.id } })} />
          <Pagination page={page} count={q.data.count} onPage={setPage} />
        </>
      )}
      <p className="mt-3 text-xs text-muted-foreground">Passwords and credentials are never shown. Bulk CSV import becomes available when the backend import endpoint is enabled. Accounts created before {fmtDate(new Date().toISOString())} are listed with their original creation date.</p>
      {confirm && <ConfirmDialog open onOpenChange={(o) => !o && setConfirm(null)} destructive={confirm.action === "deactivate"} title={`${confirm.action === "deactivate" ? "Deactivate" : "Activate"} ${confirm.user.full_name}?`} confirmLabel={confirm.action === "deactivate" ? "Deactivate account" : "Activate account"} pending={status.isPending} onConfirm={() => status.mutate(confirm)} description={confirm.action === "deactivate" ? "The user will be signed out and blocked from all future requests. This is recorded in the audit log." : "The user will be able to sign in to their portal."} />}
      <ConfirmDialog open={bulk} onOpenChange={setBulk} title={`Assign ${selected.length} student(s) to a class`} confirmLabel="Assign" pending={assign.isPending} onConfirm={() => bulkClass && assign.mutate()} description="Each row is processed separately and reported. Students outside the class's department are skipped.">
        <Select value={bulkClass} onValueChange={setBulkClass}><SelectTrigger aria-label="Target class" className="h-10"><SelectValue placeholder="Choose class" /></SelectTrigger><SelectContent>{(look.data?.classes ?? []).filter((c) => c.is_active).map((c) => <SelectItem key={c.id} value={c.id}>{c.name} · {c.department.code} · AY {c.academic_year}</SelectItem>)}</SelectContent></Select>
      </ConfirmDialog>
    </>
  );
}
