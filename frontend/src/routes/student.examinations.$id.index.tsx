/**
 * URL /student/examinations/:id — exam details and eligibility.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarClock, CheckCircle2, Lock, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, PageHeader, Panel, QueryView, StatusChip } from "@/components/app/data";
import { AlertBanner } from "@/components/app/feedback";
import { Countdown } from "@/components/exam/Countdown";
import { studentService } from "@/services/studentService";
import { fmtDateTime, titleCase } from "@/lib/format";

export const Route = createFileRoute("/student/examinations/$id/")({ component: Page });

function Page() {
  const { id } = Route.useParams();
  const q = useQuery({ queryKey: ["student", "examination", id], queryFn: () => studentService.examination(id) });
  return (
    <QueryView query={q}>{(e) => (
      <>
        <PageHeader eyebrow={titleCase(e.exam_type)} title={e.title} subtitle={e.subject.name} crumbs={[{ label: "Examinations", to: "/student/examinations" }, { label: e.subject.code ?? e.subject.name }]} actions={<StatusChip status={e.student_state} className="text-xs" />} />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-4">
            <Panel title="Examination details">
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <Field label="Subject">{e.subject.name}</Field><Field label="Assigned class">{e.classes.map((c) => c.name).join(", ")}</Field><Field label="Type">{titleCase(e.exam_type)}</Field>
                <Field label="Opens"><span className="tnum">{fmtDateTime(e.start_at)}</span></Field><Field label="Closes"><span className="tnum">{fmtDateTime(e.end_at)}</span></Field><Field label="Duration"><span className="tnum">{e.duration_minutes} minutes</span></Field>
                <Field label="Total marks"><span className="tnum">{e.total_marks}</span></Field><Field label="Questions"><span className="tnum">{e.question_count}</span></Field>
              </dl>
            </Panel>
            <Panel title="Instructions preview"><ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">{e.instructions.split("\n").slice(0, 3).map((l, i) => <li key={i}>{l}</li>)}</ol><p className="mt-3 text-xs text-muted-foreground">You'll see the full instructions before starting.</p></Panel>
          </div>
          <aside className="space-y-4">
            <div className="rise-in rounded-lg border border-border bg-card p-5 shadow-panel">
              {e.student_state === "AVAILABLE" && <><CheckCircle2 className="h-6 w-6 text-success" /><h2 className="mt-2 font-display text-xl font-semibold">Open now</h2><p className="mt-1 text-sm text-muted-foreground">You are eligible. Your timer starts when you begin the attempt.</p><Countdown to={e.end_at} label="Window closes in" /><Button asChild className="mt-4 w-full bg-role text-role-foreground"><Link to="/student/examinations/$id/instructions" params={{ id: e.id }}>Read instructions & start <ArrowRight /></Link></Button></>}
              {e.student_state === "IN_PROGRESS" && <><CalendarClock className="h-6 w-6 text-warning" /><h2 className="mt-2 font-display text-xl font-semibold">Attempt in progress</h2><p className="mt-1 text-sm text-muted-foreground">Your answers are saved. Resume before the server deadline.</p><Button asChild className="mt-4 w-full bg-role text-role-foreground"><Link to="/student/examinations/$id/attempt" params={{ id: e.id }}>Continue examination <ArrowRight /></Link></Button></>}
              {e.student_state === "UPCOMING" && <><Lock className="h-6 w-6 text-cobalt" /><h2 className="mt-2 font-display text-xl font-semibold">Not open yet</h2><p className="tnum mt-1 text-sm text-muted-foreground">Opens {fmtDateTime(e.start_at)}</p><div className="mt-3"><Countdown to={e.start_at} label="Opens in" /></div></>}
              {e.student_state === "CANCELLED" && <><XCircle className="h-6 w-6 text-destructive" /><h2 className="mt-2 font-display text-xl font-semibold">Cancelled</h2><p className="mt-1 text-sm text-muted-foreground">This examination was cancelled. Watch announcements for a revised schedule.</p></>}
              {e.attempt && e.student_state !== "IN_PROGRESS" && (
                <><CheckCircle2 className="h-6 w-6 text-success" /><h2 className="mt-2 font-display text-xl font-semibold">Submitted</h2>
                  <dl className="tnum mt-2 space-y-1 text-sm"><div className="flex justify-between"><dt className="text-muted-foreground">Started</dt><dd>{fmtDateTime(e.attempt.started_at)}</dd></div><div className="flex justify-between"><dt className="text-muted-foreground">Submitted</dt><dd>{fmtDateTime(e.attempt.submitted_at)}</dd></div><div className="flex justify-between"><dt className="text-muted-foreground">Status</dt><dd><StatusChip status={e.attempt.status} /></dd></div></dl>
                  {e.status === "PUBLISHED" ? <Button asChild variant="outline" className="mt-4 w-full"><Link to="/student/results/$id" params={{ id: e.attempt.id }}>View result</Link></Button> : <p className="mt-3 text-xs text-muted-foreground">Result awaiting publication.</p>}</>
              )}
              {!e.attempt && ["COMPLETED", "EVALUATED", "PUBLISHED"].includes(e.student_state) && <><Lock className="h-6 w-6 text-muted-foreground" /><h2 className="mt-2 font-display text-xl font-semibold">Closed</h2><p className="mt-1 text-sm text-muted-foreground">The availability window has ended and no attempt was recorded.</p></>}
            </div>
            <AlertBanner>Correct answers are never shown during an examination.</AlertBanner>
          </aside>
        </div>
      </>
    )}</QueryView>
  );
}
