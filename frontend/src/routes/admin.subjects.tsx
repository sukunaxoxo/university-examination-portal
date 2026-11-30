/**
 * URL /admin/subjects — subject CRUD and faculty assignment.
 */
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, ArchiveRestore, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDialog, DataTable, FilterSelect, PageHeader, Pagination, SearchInput, StatusChip, Toolbar } from "@/components/app/data";
import { ErrorState, NoResults, TableSkeleton } from "@/components/app/feedback";
import { ChipToggle, EntityDialog, FieldError } from "@/components/admin/EntityDialog";
import { adminService } from "@/services/adminService";
import type { Subject } from "@/types/api";
import { errorMessage, isApiError } from "@/lib/api/errors";

export const Route = createFileRoute("/admin/subjects")({ component: Page });
interface Form { id?: string; name: string; code: string; department_id: string; semester: number | null; credits: number | null; class_ids: string[]; faculty_ids: string[] }

function Page() {
  const qc = useQueryClient();
  const [search, setSearch] = useState(""); const [dep, setDep] = useState("ALL"); const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<Form | null>(null); const [errs, setErrs] = useState<Record<string, string[]>>({}); const [arch, setArch] = useState<Subject | null>(null);
  const look = useQuery({ queryKey: ["admin", "lookups"], queryFn: () => adminService.lookups() });
  const q = useQuery({ queryKey: ["admin", "subjects", search, dep, page], queryFn: () => adminService.subjects({ search, department: dep, page }), placeholderData: keepPreviousData });
  const inv = () => qc.invalidateQueries({ queryKey: ["admin"] });
  const save = useMutation({ mutationFn: () => { const d: Record<string, string[]> = {}; if (!edit?.name.trim()) d["name"] = ["Name is required."]; if (!edit?.code.trim()) d["code"] = ["Code is required."]; if (!edit?.department_id) d["department_id"] = ["Select a department."]; if (Object.keys(d).length) { setErrs(d); return Promise.reject(new Error("invalid")); } return adminService.saveSubject(edit!); }, onSuccess: () => { toast.success("Subject saved"); setEdit(null); void inv(); }, onError: (e) => { if (isApiError(e)) { setErrs(e.details); toast.error(e.message); } } });
  const archive = useMutation({ mutationFn: (id: string) => adminService.archiveSubject(id), onSuccess: (s) => { toast.success(s.is_active ? "Subject restored" : "Subject archived"); setArch(null); void inv(); }, onError: (e) => { toast.error(errorMessage(e)); setArch(null); } });
  const name = (ids: string[], list: { id: string; name?: string; full_name?: string }[]) => list.filter((x) => ids.includes(x.id)).map((x) => x.name ?? x.full_name).join(", ") || "—";
  return (
    <>
      <PageHeader title="Subjects" subtitle="Subjects, their classes and assigned faculty. Subjects referenced by examinations can't be archived." crumbs={[{ label: "Overview", to: "/admin/dashboard" }, { label: "Subjects" }]} actions={<Button className="bg-ink text-lime hover:bg-ink/90" onClick={() => { setErrs({}); setEdit({ name: "", code: "", department_id: "", semester: 1, credits: 4, class_ids: [], faculty_ids: [] }); }}><Plus /> New subject</Button>} />
      <Toolbar><SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Name or code" /><FilterSelect label="Department" value={dep} onChange={setDep} options={(look.data?.departments ?? []).map((d) => ({ value: d.id, label: d.code }))} /></Toolbar>
      {q.isPending ? <TableSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.results.length === 0 ? <NoResults onReset={() => { setSearch(""); setDep("ALL"); }} /> : (
        <>
          <DataTable caption="Subjects" rows={q.data.results} rowKey={(r) => r.id} mobileTitle={(r) => r.name} columns={[
            { key: "c", header: "Code", cell: (r) => <code>{r.code}</code> },
            { key: "n", header: "Name", mobile: false, cell: (r) => <span className="font-medium">{r.name}</span> },
            { key: "d", header: "Department", cell: (r) => r.department.code },
            { key: "s", header: "Sem", cell: (r) => <span className="tnum">{r.semester ?? "—"}</span> },
            { key: "cr", header: "Credits", cell: (r) => <span className="tnum">{r.credits ?? "—"}</span> },
            { key: "cl", header: "Classes", cell: (r) => <span className="text-xs">{name(r.class_ids, look.data?.classes ?? [])}</span> },
            { key: "f", header: "Faculty", cell: (r) => <span className="text-xs">{name(r.faculty_ids, look.data?.faculty ?? [])}</span> },
            { key: "st", header: "Status", cell: (r) => <StatusChip status={r.is_active ? "ACTIVE" : "ARCHIVED"} /> },
            { key: "a", header: "Actions", cell: (r) => <div className="flex gap-1"><Button size="icon" variant="ghost" className="h-9 w-9" aria-label={`Edit ${r.name}`} onClick={() => { setErrs({}); setEdit({ id: r.id, name: r.name, code: r.code, department_id: r.department.id, semester: r.semester, credits: r.credits, class_ids: r.class_ids, faculty_ids: r.faculty_ids }); }}><Pencil /></Button><Button size="icon" variant="ghost" className="h-9 w-9" aria-label={r.is_active ? "Archive" : "Restore"} onClick={() => setArch(r)}>{r.is_active ? <Archive /> : <ArchiveRestore />}</Button></div> },
          ]} />
          <Pagination page={page} count={q.data.count} onPage={setPage} />
        </>
      )}
      {edit && <EntityDialog open onOpenChange={(o) => !o && setEdit(null)} title={edit.id ? "Edit subject" : "New subject"} pending={save.isPending} onSubmit={() => save.mutate()}>
        <div className="grid grid-cols-[1fr_8rem] gap-2"><div className="space-y-1.5"><Label htmlFor="sn">Name</Label><Input id="sn" className="h-10" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /><FieldError errors={errs} name="name" /></div><div className="space-y-1.5"><Label htmlFor="sc">Code</Label><Input id="sc" className="h-10 uppercase" value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase() })} /><FieldError errors={errs} name="code" /></div></div>
        <div className="space-y-1.5"><Label>Department</Label><Select value={edit.department_id} onValueChange={(v) => setEdit({ ...edit, department_id: v })}><SelectTrigger className="h-10" aria-label="Department"><SelectValue placeholder="Select" /></SelectTrigger><SelectContent>{(look.data?.departments ?? []).filter((d) => d.is_active).map((d) => <SelectItem key={d.id} value={d.id}>{d.code} · {d.name}</SelectItem>)}</SelectContent></Select><FieldError errors={errs} name="department_id" /></div>
        <div className="grid grid-cols-2 gap-2"><div className="space-y-1.5"><Label htmlFor="ss">Semester</Label><Input id="ss" type="number" className="tnum h-10" value={edit.semester ?? ""} onChange={(e) => setEdit({ ...edit, semester: e.target.value ? Number(e.target.value) : null })} /></div><div className="space-y-1.5"><Label htmlFor="scr">Credits</Label><Input id="scr" type="number" className="tnum h-10" value={edit.credits ?? ""} onChange={(e) => setEdit({ ...edit, credits: e.target.value ? Number(e.target.value) : null })} /></div></div>
        <ChipToggle label="Assign to classes" items={(look.data?.classes ?? []).filter((c) => c.is_active)} value={edit.class_ids} onChange={(v) => setEdit({ ...edit, class_ids: v })} />
        <ChipToggle label="Assign faculty" items={(look.data?.faculty ?? []).filter((f) => f.status === "ACTIVE").map((f) => ({ id: f.id, name: f.full_name }))} value={edit.faculty_ids} onChange={(v) => setEdit({ ...edit, faculty_ids: v })} />
      </EntityDialog>}
      {arch && <ConfirmDialog open onOpenChange={(o) => !o && setArch(null)} destructive={arch.is_active} title={arch.is_active ? `Archive ${arch.name}?` : `Restore ${arch.name}?`} confirmLabel={arch.is_active ? "Archive" : "Restore"} pending={archive.isPending} onConfirm={() => archive.mutate(arch.id)} description="Subjects referenced by examinations or records can't be archived." />}
    </>
  );
}
