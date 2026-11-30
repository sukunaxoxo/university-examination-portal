/**
 * URL /faculty/examinations/:id — exam overview and lifecycle actions (publish, close).
 */
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BarChart3, CalendarCheck, Inbox, Pencil, PlayCircle, XCircle, ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, Field, MetricCard, PageHeader, Panel, QueryView, StatusChip } from "@/components/app/data";
import { facultyService } from "@/services/facultyService";
import { useSession } from "@/hooks/useSession";
import type { Examination } from "@/types/api";
import { errorMessage } from "@/lib/api/errors";
import { fmtDateTime, titleCase } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/faculty/examinations/$id/")({ component: Page });
type Action = "schedule" | "publish" | "cancel" | "finalizeEvaluation";
const ACTIONS: Record<Action, { label: string; title: string; text: string; from: Examination["status"][]; destructive?: boolean }> = {
  schedule: { label: "Schedule", title: "Schedule this examination?", text: "Students in the target classes will see it as upcoming.", from: ["DRAFT"] },
  publish: { label: "Open now", title: "Open the examination early?", text: "The availability window opens immediately for all target classes.", from: ["SCHEDULED"] },
  finalizeEvaluation: { label: "Finalise evaluation", title: "Finalise evaluation?", text: "Scores are locked as evaluated. Results stay hidden from students until you publish them.", from: ["COMPLETED"] },
  cancel: { label: "Cancel examination", title: "Cancel this examination?", text: "Students will be notified. This can't be undone and is recorded in the audit log.", from: ["DRAFT", "SCHEDULED", "LIVE"], destructive: true },
};

function Page() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const me = useSession().data;
  const [pending, setPending] = useState<Action | null>(null);
  const q = useQuery({ queryKey: ["faculty", "examination", id], queryFn: () => facultyService.examination(id) });
  const act = useMutation({ mutationFn: (a: Action) => facultyService[a](id), onSuccess: (_d, a) => { toast.success(`${ACTIONS[a].label}: done`); setPending(null); void qc.invalidateQueries({ queryKey: ["faculty"] }); }, onError: (e) => { toast.error(errorMessage(e)); setPending(null); } });
  return (
    <QueryView query={q}>{(e) => {
      const owner = e.creator.id === me?.id;
      const reason = (a: Action) => (!owner ? "Only the owner can change status." : !ACTIONS[a].from.includes(e.status) ? `Not available while ${e.status.toLowerCase()}.` : null);
      return (
        <>
          <PageHeader eyebrow={titleCase(e.exam_type)} title={e.title} subtitle={`${e.subject.name} · owner ${e.creator.full_name}`} crumbs={[{ label: "Examinations", to: "/faculty/examinations" }, { label: e.subject.code ?? "Exam" }]} actions={<StatusChip status={e.status} className="text-xs" />} />
          <div className="mb-4 flex flex-wrap gap-2">
            {owner && ["DRAFT", "SCHEDULED"].includes(e.status) ? <Button asChild variant="outline"><Link to="/faculty/examinations/$id/edit" params={{ id }}><Pencil /> Edit</Link></Button> : <Button variant="outline" disabled title="Content is locked after students start, or you are not the owner"><Pencil /> Edit (locked)</Button>}
            {(["schedule", "publish", "finalizeEvaluation"] as Action[]).map((a) => { const r = reason(a); const Icon = a === "schedule" ? CalendarCheck : a === "publish" ? PlayCircle : ClipboardCheck; return ACTIONS[a].from.includes(e.status) ? <Button key={a} disabled={!!r} title={r ?? undefined} onClick={() => setPending(a)} className="bg-role text-role-foreground"><Icon /> {ACTIONS[a].label}</Button> : null; })}
            <Button asChild variant="outline"><Link to="/faculty/examinations/$id/submissions" params={{ id }}><Inbox /> Submissions</Link></Button>
            <Button asChild variant="outline" disabled={!["COMPLETED", "EVALUATED", "PUBLISHED"].includes(e.status)}><Link to="/faculty/examinations/$id/results" params={{ id }}><BarChart3 /> Results</Link></Button>
            {ACTIONS.cancel.from.includes(e.status) && <Button variant="ghost" className="text-destructive" disabled={!!reason("cancel")} title={reason("cancel") ?? undefined} onClick={() => setPending("cancel")}><XCircle /> Cancel</Button>}
          </div>
          {!owner && <p className="mb-4 text-xs text-muted-foreground">You can view this examination because it covers your assigned class. Status changes are limited to its owner.</p>}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><MetricCard label="Assigned" value={e.assigned_count} /><MetricCard label="Started" value={e.started_count} /><MetricCard label="Submitted" value={e.submitted_count} accent /><MetricCard label="Pending evaluation" value={e.pending_evaluation} /></div>
          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
            <div className="space-y-4">
              <Panel title="Schedule & configuration"><dl className="grid grid-cols-2 gap-4 sm:grid-cols-3"><Field label="Opens"><span className="tnum">{fmtDateTime(e.start_at)}</span></Field><Field label="Closes"><span className="tnum">{fmtDateTime(e.end_at)}</span></Field><Field label="Duration"><span className="tnum">{e.duration_minutes} min</span></Field><Field label="Target classes">{e.classes.map((c) => c.name).join(", ")}</Field><Field label="Total marks"><span className="tnum">{e.total_marks}</span></Field><Field label="Attempt limit"><span className="tnum">{e.settings.attempt_limit}</span></Field><Field label="Negative marking">{e.settings.negative_marking ? `−${e.settings.negative_mark_value} per wrong answer` : "Off"}</Field><Field label="Result release">{titleCase(e.settings.result_release)}</Field><Field label="Answer review">{titleCase(e.settings.answer_review)}</Field></dl></Panel>
              <Panel title={<span className="tnum">Questions ({e.question_count} · {e.total_marks} marks)</span>} bodyClassName="p-0">
                <ol className="divide-y divide-border">{e.question_details.map((qq, i) => <li key={qq.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-4 py-3 text-sm"><span><span className="tnum mr-1 font-semibold">{i + 1}.</span>{qq.question_text}<span className="block text-xs text-muted-foreground">{qq.topic} · {titleCase(qq.question_type)}</span></span><span className="tnum font-semibold">{e.questions[i]?.marks}</span></li>)}</ol>
              </Panel>
            </div>
            <Panel title="Status history">
              <ol className="relative space-y-4 border-l-2 border-border pl-4">{[...e.history].reverse().map((h, i) => <li key={i} className="relative"><span className={cn("absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full", i === 0 ? "bg-role" : "bg-border")} /><div className="flex items-center gap-2"><StatusChip status={h.status === "CREATED" || h.status === "EDITED" ? "DRAFT" : h.status} label={titleCase(h.status)} /></div><p className="mt-1 text-sm">{h.note}</p><p className="tnum text-xs text-muted-foreground">{fmtDateTime(h.at)} · {h.actor}</p></li>)}</ol>
            </Panel>
          </div>
          {pending && <ConfirmDialog open onOpenChange={(o) => !o && setPending(null)} title={ACTIONS[pending].title} description={ACTIONS[pending].text} confirmLabel={ACTIONS[pending].label} destructive={ACTIONS[pending].destructive ?? false} pending={act.isPending} onConfirm={() => act.mutate(pending)} />}
        </>
      );
    }}</QueryView>
  );
}
