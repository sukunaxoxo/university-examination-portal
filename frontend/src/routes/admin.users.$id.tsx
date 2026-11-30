/**
 * URL /admin/users/:id — user detail, status changes and password reset.
 */
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDialog, Field, PageHeader, Panel, QueryView, StatusChip } from "@/components/app/data";
import { adminService } from "@/services/adminService";
import { errorMessage } from "@/lib/api/errors";
import { fmtDateTime, initials, titleCase } from "@/lib/format";

export const Route = createFileRoute("/admin/users/$id")({ component: Page });

function Page() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState<"activate" | "deactivate" | null>(null);
  const [cls, setCls] = useState("");
  const q = useQuery({ queryKey: ["admin", "user", id], queryFn: () => adminService.user(id) });
  const look = useQuery({ queryKey: ["admin", "lookups"], queryFn: () => adminService.lookups() });
  const inv = () => qc.invalidateQueries({ queryKey: ["admin"] });
  const st = useMutation({ mutationFn: (a: "activate" | "deactivate") => adminService[a](id), onSuccess: (u) => { toast.success(`Account ${u.status.toLowerCase()}`); setConfirm(null); void inv(); }, onError: (e) => { toast.error(errorMessage(e)); setConfirm(null); } });
  const move = useMutation({ mutationFn: () => adminService.updateUser(id, { class_id: cls }), onSuccess: () => { toast.success("Class updated"); void inv(); }, onError: (e) => toast.error(errorMessage(e)) });
  return (
    <QueryView query={q}>{(u) => (
      <>
        <PageHeader title={u.full_name} subtitle={`${titleCase(u.role)} · ${u.identifier}`} crumbs={[{ label: "Users", to: "/admin/users" }, { label: u.full_name }]}
          actions={u.role !== "ADMIN" ? (u.status === "ACTIVE" ? <Button variant="outline" className="text-destructive" onClick={() => setConfirm("deactivate")}><XCircle /> Deactivate</Button> : <Button onClick={() => setConfirm("activate")}><CheckCircle2 /> {u.status === "PENDING" ? "Approve & activate" : "Activate"}</Button>) : undefined} />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4">
            <Panel>
              <div className="flex items-center gap-4"><span className="grid h-14 w-14 place-items-center rounded-full bg-ink font-display text-xl text-lime">{initials(u.full_name)}</span><div className="min-w-0"><p className="truncate font-medium">{u.email}</p><p className="text-sm text-muted-foreground">@{u.username}</p></div><StatusChip status={u.status} className="ml-auto" /></div>
              <dl className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3"><Field label="Role">{titleCase(u.role)}</Field><Field label="Department">{u.department?.name ?? "—"}</Field>{u.role === "STUDENT" && <><Field label="Class">{u.academic_class?.name ?? "—"}</Field><Field label="Course">{u.course ?? "—"}</Field><Field label="Semester">{u.semester ?? "—"}</Field><Field label="Academic year">{u.academic_year ?? "—"}</Field></>}{u.role === "FACULTY" && <Field label="Designation">{u.designation ?? "Not provided"}</Field>}<Field label="Created"><span className="tnum">{fmtDateTime(u.created_at)}</span></Field><Field label="Updated"><span className="tnum">{fmtDateTime(u.updated_at)}</span></Field><Field label="Last login"><span className="tnum">{fmtDateTime(u.last_login)}</span></Field></dl>
            </Panel>
            {u.role === "STUDENT" && (
              <Panel title="Examination participation" bodyClassName="p-0">{u.participation.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No attempts recorded.</p> : <ul className="divide-y divide-border">{u.participation.map((p, i) => <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 px-4 py-2.5 text-sm"><span className="min-w-0"><span className="block truncate">{p.exam}</span><span className="tnum text-xs text-muted-foreground">{fmtDateTime(p.at)}</span></span><StatusChip status={p.status} /></li>)}</ul>}</Panel>
            )}
            {u.role === "FACULTY" && <Panel title="Teaching assignments" bodyClassName="p-0">{u.assignments.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No assignments yet. Assign subjects from the Subjects page.</p> : <ul className="divide-y divide-border">{u.assignments.map((a, i) => <li key={i} className="flex justify-between px-4 py-2.5 text-sm"><span>{a.subject.code} · {a.subject.name}</span><span className="text-muted-foreground">{a.academic_class.name}</span></li>)}</ul>}</Panel>}
          </div>
          <div className="space-y-4">
            {u.role === "STUDENT" && <Panel title="Change class"><div className="space-y-2"><Select value={cls} onValueChange={setCls}><SelectTrigger className="h-10" aria-label="New class"><SelectValue placeholder="Select class" /></SelectTrigger><SelectContent>{(look.data?.classes ?? []).filter((c) => c.department.id === u.department?.id && c.is_active).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent></Select><Button size="sm" disabled={!cls || move.isPending} onClick={() => move.mutate()}>Assign</Button></div></Panel>}
            <Panel title="Account audit history" bodyClassName="p-0">{u.audit.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No events.</p> : <ul className="divide-y divide-border">{u.audit.map((l) => <li key={l.id} className="px-4 py-2.5"><div className="flex justify-between gap-2"><code className="text-xs">{l.action}</code><StatusChip status={l.outcome} /></div><p className="tnum text-xs text-muted-foreground">{fmtDateTime(l.timestamp)}</p></li>)}</ul>}</Panel>
            <p className="text-xs text-muted-foreground">Impersonation is disabled. Passwords and credentials are never displayed.</p>
          </div>
        </div>
        {confirm && <ConfirmDialog open onOpenChange={(o) => !o && setConfirm(null)} destructive={confirm === "deactivate"} title={confirm === "deactivate" ? "Deactivate this account?" : "Activate this account?"} confirmLabel={confirm === "deactivate" ? "Deactivate" : "Activate"} pending={st.isPending} onConfirm={() => st.mutate(confirm)} description={confirm === "deactivate" ? "The user is signed out and blocked from future requests." : "The user will be able to sign in."} />}
      </>
    )}</QueryView>
  );
}
