/**
 * URL /student/examinations/:id/instructions — rules acknowledgement before starting an attempt.
 */
import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, PageHeader, Panel, QueryView } from "@/components/app/data";
import { AlertBanner } from "@/components/app/feedback";
import { studentService } from "@/services/studentService";
import { errorMessage } from "@/lib/api/errors";
import { fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/student/examinations/$id/instructions")({ component: Page });

function Page() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [ack, setAck] = useState(false); const [confirm, setConfirm] = useState(false);
  const q = useQuery({ queryKey: ["student", "examination", id], queryFn: () => studentService.examination(id) });
  // The start endpoint creates (or resumes) the attempt server-side; nothing is created locally.
  const start = useMutation({ mutationFn: () => studentService.startExamination(id), onSuccess: (a) => { qc.setQueryData(["student", "attempt-for", id], a); void navigate({ to: "/student/examinations/$id/attempt", params: { id } }); } });
  return (
    <QueryView query={q}>{(e) => (
      <>
        <PageHeader title="Before you begin" subtitle={e.title} crumbs={[{ label: "Examinations", to: "/student/examinations" }, { label: e.subject.code ?? "Exam", to: `/student/examinations/${e.id}` }, { label: "Instructions" }]} />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <Panel title="Instructions">
            <ol className="list-decimal space-y-3 pl-5 text-[15px] leading-relaxed">{e.instructions.split("\n").map((l, i) => <li key={i}>{l}</li>)}</ol>
            <div className="mt-6 space-y-2"><AlertBanner tone="warning"><strong>Server-controlled deadline.</strong> Your deadline is the earlier of {e.duration_minutes} minutes from starting, or the window close at {fmtDateTime(e.end_at)}. The clock on your device does not affect it.</AlertBanner></div>
          </Panel>
          <aside className="rise-in h-fit space-y-4 rounded-lg border border-border bg-card p-5 shadow-panel">
            <dl className="tnum space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Subject</dt><dd className="text-right font-medium">{e.subject.name}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Questions</dt><dd className="font-medium">{e.question_count}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Total marks</dt><dd className="font-medium">{e.total_marks}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">Duration</dt><dd className="font-medium">{e.duration_minutes} min</dd></div>
            </dl>
            <label className="flex cursor-pointer items-start gap-3 rounded-md border border-border p-3 text-sm"><Checkbox checked={ack} onCheckedChange={(v) => setAck(v === true)} className="mt-0.5" /><span>I have read and understood the instructions and the examination rules.</span></label>
            {start.isError && <AlertBanner tone="danger">{errorMessage(start.error)}</AlertBanner>}
            {e.student_state === "AVAILABLE" || e.student_state === "IN_PROGRESS" ? (
              <Button className="press h-11 w-full bg-role text-role-foreground" disabled={!ack} onClick={() => (e.student_state === "IN_PROGRESS" ? start.mutate() : setConfirm(true))}>{e.student_state === "IN_PROGRESS" ? "Resume examination" : "Start examination"}</Button>
            ) : <AlertBanner>This examination is not open for attempts right now.</AlertBanner>}
            <Button asChild variant="ghost" className="w-full"><Link to="/student/examinations/$id" params={{ id }}>Back to details</Link></Button>
          </aside>
        </div>
        <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Start the examination now?" description={<>Your {e.duration_minutes}-minute timer starts immediately and can't be paused.</>} confirmLabel="Start now" pending={start.isPending} onConfirm={() => start.mutate()} />
      </>
    )}</QueryView>
  );
}
