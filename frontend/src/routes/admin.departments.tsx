/**
 * URL /admin/departments — department CRUD (EntityDialog).
 */
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, ArchiveRestore, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog, DataTable, FilterSelect, PageHeader, Pagination, SearchInput, StatusChip, Toolbar } from "@/components/app/data";
import { ErrorState, NoResults, TableSkeleton } from "@/components/app/feedback";
import { EntityDialog, FieldError } from "@/components/admin/EntityDialog";
import { adminService } from "@/services/adminService";
import type { Department } from "@/types/api";
import { errorMessage, isApiError } from "@/lib/api/errors";

export const Route = createFileRoute("/admin/departments")({ component: Page });

function Page() {
  const qc = useQueryClient();
  const [search, setSearch] = useState(""); const [status, setStatus] = useState("ALL"); const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<Partial<Department> | null>(null); const [errs, setErrs] = useState<Record<string, string[]>>({});
  const [arch, setArch] = useState<Department | null>(null);
  const q = useQuery({ queryKey: ["admin", "departments", search, status, page], queryFn: () => adminService.departments({ search, status, page }), placeholderData: keepPreviousData });
  const inv = () => qc.invalidateQueries({ queryKey: ["admin"] });
  const save = useMutation({ mutationFn: () => { const d: Record<string, string[]> = {}; if (!edit?.name?.trim()) d["name"] = ["Name is required."]; if (!edit?.code?.trim()) d["code"] = ["Code is required."]; if (Object.keys(d).length) { setErrs(d); return Promise.reject(new Error("invalid")); } return adminService.saveDepartment({ ...(edit?.id ? { id: edit.id } : {}), name: edit?.name ?? "", code: edit?.code ?? "", description: edit?.description ?? "" }); }, onSuccess: () => { toast.success("Department saved"); setEdit(null); void inv(); }, onError: (e) => { if (isApiError(e)) { setErrs(e.details); toast.error(e.message); } } });
  const archive = useMutation({ mutationFn: (id: string) => adminService.archiveDepartment(id), onSuccess: (d) => { toast.success(d.is_active ? "Department restored" : "Department archived"); setArch(null); void inv(); }, onError: (e) => { toast.error(errorMessage(e)); setArch(null); } });
  return (
    <>
      <PageHeader title="Departments" subtitle="Academic departments. Departments with active classes can't be archived." crumbs={[{ label: "Overview", to: "/admin/dashboard" }, { label: "Departments" }]} actions={<Button className="bg-ink text-lime hover:bg-ink/90" onClick={() => { setErrs({}); setEdit({}); }}><Plus /> New department</Button>} />
      <Toolbar><SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Name or code" /><FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: "ACTIVE", label: "Active" }, { value: "ARCHIVED", label: "Archived" }]} /></Toolbar>
      {q.isPending ? <TableSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.results.length === 0 ? <NoResults onReset={() => { setSearch(""); setStatus("ALL"); }} /> : (
        <>
          <DataTable caption="Departments" rows={q.data.results} rowKey={(r) => r.id} mobileTitle={(r) => r.name} columns={[
            { key: "n", header: "Name", mobile: false, cell: (r) => <span className="font-medium">{r.name}</span> },
            { key: "c", header: "Code", cell: (r) => <code>{r.code}</code> },
            { key: "s", header: "Status", cell: (r) => <StatusChip status={r.is_active ? "ACTIVE" : "ARCHIVED"} /> },
            { key: "cl", header: "Classes", cell: (r) => <span className="tnum">{r.class_count}</span> },
            { key: "su", header: "Subjects", cell: (r) => <span className="tnum">{r.subject_count}</span> },
            { key: "f", header: "Faculty", cell: (r) => <span className="tnum">{r.faculty_count}</span> },
            { key: "a", header: "Actions", cell: (r) => <div className="flex gap-1"><Button size="icon" variant="ghost" className="h-9 w-9" aria-label={`Edit ${r.name}`} onClick={() => { setErrs({}); setEdit(r); }}><Pencil /></Button><Button size="icon" variant="ghost" className="h-9 w-9" aria-label={r.is_active ? `Archive ${r.name}` : `Restore ${r.name}`} onClick={() => setArch(r)}>{r.is_active ? <Archive /> : <ArchiveRestore />}</Button></div> },
          ]} />
          <Pagination page={page} count={q.data.count} onPage={setPage} />
        </>
      )}
      <EntityDialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)} title={edit?.id ? "Edit department" : "New department"} pending={save.isPending} onSubmit={() => save.mutate()}>
        <div className="space-y-1.5"><Label htmlFor="dn">Name</Label><Input id="dn" className="h-10" value={edit?.name ?? ""} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /><FieldError errors={errs} name="name" /></div>
        <div className="space-y-1.5"><Label htmlFor="dc">Code</Label><Input id="dc" className="h-10 uppercase" value={edit?.code ?? ""} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase() })} /><FieldError errors={errs} name="code" /></div>
        <div className="space-y-1.5"><Label htmlFor="dd">Description</Label><Textarea id="dd" rows={2} value={edit?.description ?? ""} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
      </EntityDialog>
      {arch && <ConfirmDialog open onOpenChange={(o) => !o && setArch(null)} destructive={arch.is_active} title={arch.is_active ? `Archive ${arch.name}?` : `Restore ${arch.name}?`} confirmLabel={arch.is_active ? "Archive" : "Restore"} pending={archive.isPending} onConfirm={() => archive.mutate(arch.id)} description={arch.is_active ? "Archived departments are hidden from new assignments. Records remain intact." : "The department becomes available for new classes and subjects."} />}
    </>
  );
}
