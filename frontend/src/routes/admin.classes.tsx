/**
 * URL /admin/classes — class/section CRUD (EntityDialog).
 */
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, ArchiveRestore, Pencil, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDialog, DataTable, FilterSelect, PageHeader, Pagination, SearchInput, StatusChip, Toolbar } from "@/components/app/data";
import { ErrorState, NoResults, TableSkeleton } from "@/components/app/feedback";
import { ChipToggle, EntityDialog, FieldError } from "@/components/admin/EntityDialog";
import { adminService } from "@/services/adminService";
import type { AcademicClass } from "@/types/api";
import { errorMessage, isApiError } from "@/lib/api/errors";

export const Route = createFileRoute("/admin/classes")({ component: Page });
interface Form { id?: string; name: string; department_id: string; course: string; semester: number; academic_year: string; subject_ids: string[] }

function Page() {
  const qc = useQueryClient();
  const [search, setSearch] = useState(""); const [dep, setDep] = useState("ALL"); const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<Form | null>(null); const [errs, setErrs] = useState<Record<string, string[]>>({}); const [arch, setArch] = useState<AcademicClass | null>(null);
  const look = useQuery({ queryKey: ["admin", "lookups"], queryFn: () => adminService.lookups() });
  const q = useQuery({ queryKey: ["admin", "classes", search, dep, page], queryFn: () => adminService.classes({ search, department: dep, page }), placeholderData: keepPreviousData });
  const inv = () => qc.invalidateQueries({ queryKey: ["admin"] });
  const save = useMutation({ mutationFn: () => { const d: Record<string, string[]> = {}; if (!edit?.name.trim()) d["name"] = ["Name is required."]; if (!edit?.department_id) d["department_id"] = ["Select a department."]; if (!/^\d{4}-\d{4}$/.test(edit?.academic_year ?? "")) d["academic_year"] = ["Use the format 2026-2027."]; if (Object.keys(d).length) { setErrs(d); return Promise.reject(new Error("invalid")); } return adminService.saveClass(edit!); }, onSuccess: () => { toast.success("Class saved"); setEdit(null); void inv(); }, onError: (e) => { if (isApiError(e)) { setErrs(e.details); toast.error(e.message); } } });
  const archive = useMutation({ mutationFn: (id: string) => adminService.archiveClass(id), onSuccess: (c) => { toast.success(c.is_active ? "Class restored" : "Class archived"); setArch(null); void inv(); }, onError: (e) => { toast.error(errorMessage(e)); setArch(null); } });
  const subjectsFor = (depId: string) => (look.data?.subjects ?? []).filter((s) => !depId || s.department.id === depId).map((s) => ({ id: s.id, name: s.code }));
  return (
    <>
      <PageHeader title="Classes" subtitle="Class, course, semester and academic-year definitions with their subjects." crumbs={[{ label: "Overview", to: "/admin/dashboard" }, { label: "Classes" }]} actions={<Button className="bg-ink text-lime hover:bg-ink/90" onClick={() => { setErrs({}); setEdit({ name: "", department_id: "", course: "B.Tech", semester: 1, academic_year: "2026-2027", subject_ids: [] }); }}><Plus /> New class</Button>} />
      <Toolbar><SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Class or course" /><FilterSelect label="Department" value={dep} onChange={setDep} options={(look.data?.departments ?? []).map((d) => ({ value: d.id, label: d.code }))} /></Toolbar>
      {q.isPending ? <TableSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.results.length === 0 ? <NoResults onReset={() => { setSearch(""); setDep("ALL"); }} /> : (
        <>
          <DataTable caption="Classes" rows={q.data.results} rowKey={(r) => r.id} mobileTitle={(r) => r.name} columns={[
            { key: "n", header: "Class", mobile: false, cell: (r) => <span className="font-medium">{r.name}</span> },
            { key: "d", header: "Department", cell: (r) => r.department.code },
            { key: "c", header: "Course", cell: (r) => r.course },
            { key: "s", header: "Semester", cell: (r) => <span className="tnum">{r.semester}</span> },
            { key: "y", header: "Year", cell: (r) => <span className="tnum">{r.academic_year}</span> },
            { key: "st", header: "Students", cell: (r) => <span className="tnum">{r.student_count}</span> },
            { key: "su", header: "Subjects", cell: (r) => <span className="text-xs">{(look.data?.subjects ?? []).filter((s) => r.subject_ids.includes(s.id)).map((s) => s.code).join(", ") || "—"}</span> },
            { key: "x", header: "Status", cell: (r) => <StatusChip status={r.is_active ? "ACTIVE" : "ARCHIVED"} /> },
            { key: "a", header: "Actions", cell: (r) => <div className="flex gap-1"><Button asChild size="icon" variant="ghost" className="h-9 w-9"><Link to="/admin/users/students" aria-label="Assign students"><Users /></Link></Button><Button size="icon" variant="ghost" className="h-9 w-9" aria-label={`Edit ${r.name}`} onClick={() => { setErrs({}); setEdit({ id: r.id, name: r.name, department_id: r.department.id, course: r.course, semester: r.semester, academic_year: r.academic_year, subject_ids: r.subject_ids }); }}><Pencil /></Button><Button size="icon" variant="ghost" className="h-9 w-9" aria-label={r.is_active ? "Archive" : "Restore"} onClick={() => setArch(r)}>{r.is_active ? <Archive /> : <ArchiveRestore />}</Button></div> },
          ]} />
          <Pagination page={page} count={q.data.count} onPage={setPage} />
        </>
      )}
      {edit && <EntityDialog open onOpenChange={(o) => !o && setEdit(null)} title={edit.id ? "Edit class" : "New class"} pending={save.isPending} onSubmit={() => save.mutate()}>
        <div className="space-y-1.5"><Label htmlFor="cn">Class name</Label><Input id="cn" className="h-10" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /><FieldError errors={errs} name="name" /></div>
        <div className="space-y-1.5"><Label>Department</Label><Select value={edit.department_id} onValueChange={(v) => setEdit({ ...edit, department_id: v, subject_ids: [] })}><SelectTrigger className="h-10" aria-label="Department"><SelectValue placeholder="Select" /></SelectTrigger><SelectContent>{(look.data?.departments ?? []).filter((d) => d.is_active).map((d) => <SelectItem key={d.id} value={d.id}>{d.code} · {d.name}</SelectItem>)}</SelectContent></Select><FieldError errors={errs} name="department_id" /></div>
        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1.5"><Label htmlFor="co">Course</Label><Input id="co" className="h-10" value={edit.course} onChange={(e) => setEdit({ ...edit, course: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="se">Semester</Label><Input id="se" type="number" min={1} max={10} className="tnum h-10" value={edit.semester} onChange={(e) => setEdit({ ...edit, semester: Number(e.target.value) })} /></div>
          <div className="space-y-1.5"><Label htmlFor="ay">Year</Label><Input id="ay" className="tnum h-10" value={edit.academic_year} onChange={(e) => setEdit({ ...edit, academic_year: e.target.value })} /></div>
        </div>
        <FieldError errors={errs} name="academic_year" />
        <ChipToggle label="Subjects taught to this class" items={subjectsFor(edit.department_id)} value={edit.subject_ids} onChange={(v) => setEdit({ ...edit, subject_ids: v })} />
      </EntityDialog>}
      {arch && <ConfirmDialog open onOpenChange={(o) => !o && setArch(null)} destructive={arch.is_active} title={arch.is_active ? `Archive ${arch.name}?` : `Restore ${arch.name}?`} confirmLabel={arch.is_active ? "Archive" : "Restore"} pending={archive.isPending} onConfirm={() => archive.mutate(arch.id)} description="Classes with scheduled or live examinations can't be archived. Student records are kept." />}
    </>
  );
}
