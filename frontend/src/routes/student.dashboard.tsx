/**
 * URL /student/dashboard — live/upcoming exams, recent results and notices.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarClock, Dumbbell, FileText, Award } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MetricCard, PageHeader, Panel, QueryView, StatusChip } from "@/components/app/data";
import { BarsChart, TrendChart } from "@/components/app/charts";
import { DemoBadge, EmptyState } from "@/components/app/feedback";
import { Countdown } from "@/components/exam/Countdown";
import { studentService } from "@/services/studentService";
import { fmtDate, fmtDateTime, fmtLongDay, fmtTime } from "@/lib/format";

export const Route = createFileRoute("/student/dashboard")({ component: Page });

function Page() {
  const q = useQuery({ queryKey: ["student", "dashboard"], queryFn: () => studentService.dashboard() });
  return (
    <QueryView query={q}>
      {(d) => (
        <>
          <PageHeader eyebrow={fmtLongDay(new Date())} title={<>Good day, {d.profile.user.full_name.split(" ")[0]}.</>}
            subtitle={<span className="tnum">{d.profile.roll_number} · {d.profile.academic_class.name} · Semester {d.profile.academic_class.semester} · {d.profile.department.name} · AY {d.profile.academic_year}</span>}
            actions={<><Button asChild variant="outline"><Link to="/student/practice"><Dumbbell /> Practice</Link></Button><Button asChild variant="outline"><Link to="/student/results"><Award /> View results</Link></Button><Button asChild className="bg-role text-role-foreground"><Link to="/student/examinations"><FileText /> View examinations</Link></Button></>} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard index={0} label="Upcoming" value={d.metrics.upcoming} hint="Scheduled examinations" />
            <MetricCard index={1} label="Available now" value={d.metrics.available} hint="Open to attempt" accent />
            <MetricCard index={2} label="Completed" value={d.metrics.completed} hint="Submitted attempts" />
            <MetricCard index={3} label="Results published" value={d.metrics.published_results} hint="Released by faculty" />
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
            {d.next_exam ? (
              <section className="rise-in relative overflow-hidden rounded-lg bg-ink p-5 text-ivory shadow-panel sm:p-6">
                <div className="grid-paper pointer-events-none absolute inset-0 opacity-20" aria-hidden="true" />
                <div className="relative">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-lime"><CalendarClock className="h-4 w-4" /> Next examination</div>
                  <h2 className="mt-3 font-display text-2xl font-semibold leading-tight sm:text-3xl">{d.next_exam.title}</h2>
                  <dl className="tnum mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                    <div><dt className="text-ivory/60">Date</dt><dd className="font-medium">{fmtDate(d.next_exam.start_at)}</dd></div>
                    <div><dt className="text-ivory/60">Opens</dt><dd className="font-medium">{fmtTime(d.next_exam.start_at)}</dd></div>
                    <div><dt className="text-ivory/60">Duration</dt><dd className="font-medium">{d.next_exam.duration_minutes} min</dd></div>
                    <div><dt className="text-ivory/60">Status</dt><dd><StatusChip status={d.next_exam.student_state} /></dd></div>
                  </dl>
                  <div className="mt-5 flex flex-wrap items-center gap-4">
                    <Countdown to={d.next_exam.student_state === "UPCOMING" ? d.next_exam.start_at : d.next_exam.end_at} label={d.next_exam.student_state === "UPCOMING" ? "Opens in" : "Window closes in"} />
                    <Button asChild className="bg-lime text-ink hover:bg-lime/90"><Link to="/student/examinations/$id" params={{ id: d.next_exam.id }}>{d.next_exam.student_state === "IN_PROGRESS" ? "Continue" : d.next_exam.student_state === "AVAILABLE" ? "Start" : "View details"} <ArrowRight /></Link></Button>
                  </div>
                </div>
              </section>
            ) : <EmptyState title="No upcoming examinations" description="When your faculty schedule an examination for your class, it will appear here." />}
            <Panel title="Upcoming schedule" action={<Link to="/student/examinations" className="text-xs font-semibold text-role hover:underline">All</Link>} bodyClassName="p-0">
              {d.upcoming.length === 0 ? <p className="p-4 text-sm text-muted-foreground">Nothing scheduled.</p> : (
                <ul className="divide-y divide-border">{d.upcoming.map((e) => (
                  <li key={e.id}><Link to="/student/examinations/$id" params={{ id: e.id }} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 hover:bg-role-soft/50">
                    <span className="min-w-0"><span className="block truncate text-sm font-medium">{e.title}</span><span className="tnum block text-xs text-muted-foreground">{fmtDateTime(e.start_at)} · {e.duration_minutes} min</span></span><StatusChip status={e.student_state} />
                  </Link></li>))}</ul>
              )}
            </Panel>
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Panel title={<span className="flex items-center gap-2">Score trend <DemoBadge /></span>}><TrendChart data={d.score_trend} /></Panel>
            <Panel title={<span className="flex items-center gap-2">Subject performance <DemoBadge /></span>}><BarsChart data={d.subject_performance} horizontal /></Panel>
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-[1.3fr_1fr]">
            <Panel title="Recent results" action={<Link to="/student/results" className="text-xs font-semibold text-role hover:underline">All results</Link>} bodyClassName="p-0">
              <ul className="divide-y divide-border">{d.recent_results.map((r) => (
                <li key={r.id}><Link to="/student/results/$id" params={{ id: r.id }} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 hover:bg-role-soft/50">
                  <span className="min-w-0"><span className="block truncate text-sm font-medium">{r.examination.title}</span><span className="tnum block text-xs text-muted-foreground">{fmtDate(r.exam_date)}</span></span>
                  {r.publication_status === "PUBLISHED" ? <span className="tnum text-right text-sm font-semibold">{r.score}/{r.maximum_marks}<span className="block text-xs font-normal text-muted-foreground">{r.grade}</span></span> : <StatusChip status="AWAITING_PUBLICATION" />}
                </Link></li>))}</ul>
            </Panel>
            <Panel title="Announcements" action={<Link to="/announcements" className="text-xs font-semibold text-role hover:underline">All</Link>} bodyClassName="p-0">
              <ul className="divide-y divide-border">{d.announcements.map((a) => (
                <li key={a.id}><Link to="/announcements/$id" params={{ id: a.id }} className="block px-4 py-3 hover:bg-role-soft/50"><span className="flex items-center gap-2">{a.priority !== "NORMAL" && <StatusChip status={a.priority} />}<span className="tnum text-xs text-muted-foreground">{fmtDate(a.published_at)}</span></span><span className="mt-1 block text-sm font-medium">{a.title}</span></Link></li>))}</ul>
            </Panel>
          </div>
        </>
      )}
    </QueryView>
  );
}
