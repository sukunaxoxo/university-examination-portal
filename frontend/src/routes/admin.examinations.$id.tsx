/**
 * URL /admin/examinations/:id — exam detail with admin actions.
 */
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog, Field, MetricCard, PageHeader, Panel, QueryView, StatusChip } from "@/components/app/data";
import { adminService } from "@/services/adminService";
import { errorMessage, isApiError } from "@/lib/api/errors";
import { fmtDateTime, titleCase } from "@/lib/format";

export const Route = createFileRoute("/admin/examinations/$id")({ component: Page });

function Page() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false); const [reason, setReason] = useState("");
  const q = useQuery({ queryKey: ["admin", "examination", id], queryFn: () => adminService.examination(id) });
  const cancel = useMutation({ mutationFn: () => adminService.cancelExamination(id, reason), onSuccess: () => { toast.success("Examination cancelled and logged"); setOpen(false); void qc.invalidateQueries({ queryKey: ["admin"] }); }, onError: (e) => { if (!(isApiError(e) && e.details["reason"])) setOpen(false); toast.error(isApiError(e) && e.details["reason"] ? e.details["reason"][0] ?? "" : errorMessage(e)); } });
  return (
    <QueryView query={q}>{(e) => (
      <>
        <PageHeader eyebrow={titleCase(e.exam_type)} title={e.title} subtitle={`${e.subject.name} · ${e.department.name}`} crumbs={[{ label: "Examinations", to: "/admin/examinations" }, { label: e.subject.code ?? "Exam" }]}
          actions={<><StatusChip status={e.status} className="text-xs" />{["DRAFT", "SCHEDULED", "LIVE"].includes(e.status) && <Button variant="outline" className="text-destructive" onClick={() => setOpen(true)}><XCircle /> Administrative cancellation</Button>}</>} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><MetricCard label="Assigned" value={e.assigned_count} /><MetricCard label="Started" value={e.started_count} /><MetricCard label="Submitted" value={e.submitted_count} accent /><MetricCard label="Pending evaluation" value={e.pending_evaluation} /></div>
        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4">
            <Panel title="Metadata"><dl className="grid grid-cols-2 gap-4 sm:grid-cols-3"><Field label="Owner">{e.creator.full_name}</Field><Field label="Target classes">{e.classes.map((c) => c.name).join(", ")}</Field><Field label="Academic year"><span className="tnum">{e.academic_year} · Sem {e.semester}</span></Field><Field label="Opens"><span className="tnum">{fmtDateTime(e.start_at)}</span></Field><Field label="Closes"><span className="tnum">{fmtDateTime(e.end_at)}</span></Field><Field label="Duration"><span className="tnum">{e.duration_minutes} min</span></Field><Field label="Questions / marks"><span className="tnum">{e.question_count} / {e.total_marks}</span></Field><Field label="Results">{e.status === "PUBLISHED" ? "Published" : ["COMPLETED", "EVALUATED"].includes(e.status) ? "Awaiting publication" : "Not applicable yet"}</Field><Field label="Release policy">{titleCase(e.settings.result_release)}</Field></dl></Panel>
            <Panel title="Audit events" bodyClassName="p-0">{e.audit.length === 0 ? <p className="p-4 text-sm text-muted-foreground">No audit events recorded for this examination.</p> : <ul className="divide-y divide-border">{e.audit.map((l) => <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 px-4 py-2.5 text-sm"><span><code className="text-xs">{l.action}</code> · {l.actor.full_name}<span className="tnum block text-xs text-muted-foreground">{fmtDateTime(l.timestamp)}</span></span><StatusChip status={l.outcome} /></li>)}</ul>}</Panel>
          </div>
          <Panel title="Timeline"><ol className="relative space-y-4 border-l-2 border-border pl-4">{[...e.history].reverse().map((h, i) => <li key={i}><StatusChip status={h.status === "CREATED" || h.status === "EDITED" ? "DRAFT" : h.status} label={titleCase(h.status)} /><p className="mt-1 text-sm">{h.note}</p><p className="tnum text-xs text-muted-foreground">{fmtDateTime(h.at)} · {h.actor}</p></li>)}</ol></Panel>
        </div>
        <p className="mt-4 text-xs text-muted-foreground">Administrators cannot edit faculty exam content or student answers from this view.</p>
        <ConfirmDialog open={open} onOpenChange={setOpen} destructive title="Cancel this examination?" confirmLabel="Cancel examination" pending={cancel.isPending} onConfirm={() => cancel.mutate()} description="This is an exceptional administrative action. Students and the owning faculty member are notified, and the reason is recorded in the audit log.">
          <div className="space-y-1.5"><Label htmlFor="reason">Reason (required)</Label><Textarea id="reason" rows={3} value={reason} onChange={(ev) => setReason(ev.target.value)} /></div>
        </ConfirmDialog>
      </>
    )}</QueryView>
  );
}
