/**
 * URL /faculty/dashboard — teaching overview, pending evaluations, upcoming exams.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { FilePlus2, PlusCircle, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MetricCard, PageHeader, Panel, QueryView, StatusChip } from "@/components/app/data";
import { BarsChart } from "@/components/app/charts";
import { DemoBadge } from "@/components/app/feedback";
import { facultyService } from "@/services/facultyService";
import { fmtDate, fmtDateTime, fmtLongDay, fmtTime } from "@/lib/format";

export const Route = createFileRoute("/faculty/dashboard")({ component: Page });

function Page() {
  const q = useQuery({ queryKey: ["faculty", "dashboard"], queryFn: () => facultyService.dashboard() });
  return (
    <QueryView query={q}>{(d) => {
      const live = d.schedule.find((e) => e.status === "LIVE");
      return (
        <>
          <PageHeader eyebrow={fmtLongDay(new Date())} title={<>Welcome, {d.profile.user.full_name}.</>} subtitle={<span className="tnum">{d.profile.designation ?? "Faculty"} · {d.profile.department.name} · {d.profile.employee_id}</span>}
            actions={<><Button asChild variant="outline"><Link to="/faculty/questions/create"><PlusCircle /> Add question</Link></Button>{live && <Button asChild variant="outline"><Link to="/faculty/examinations/$id/submissions" params={{ id: live.id }}><Inbox /> View submissions</Link></Button>}<Button asChild className="bg-role text-role-foreground"><Link to="/faculty/examinations/create"><FilePlus2 /> Create examination</Link></Button></>} />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard index={0} label="Active (live)" value={d.metrics.active} accent /><MetricCard index={1} label="Upcoming" value={d.metrics.upcoming} /><MetricCard index={2} label="Total submissions" value={d.metrics.submissions} /><MetricCard index={3} label="Pending review" value={d.metrics.pending_review} hint="Manual evaluation or publication" />
          </div>
          <div className="mt-6 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            <Panel title="Upcoming schedule" bodyClassName="p-0">
              <ol className="divide-y divide-border">{d.schedule.map((e) => (
                <li key={e.id}><Link to="/faculty/examinations/$id" params={{ id: e.id }} className="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 hover:bg-role-soft/50">
                  <span className="tnum text-center leading-tight"><span className="block font-display text-2xl font-semibold">{fmtDate(e.start_at).slice(0, 2)}</span><span className="text-xs uppercase text-muted-foreground">{fmtDate(e.start_at).slice(3, 6)}</span></span>
                  <span className="min-w-0"><span className="block truncate text-sm font-medium">{e.title}</span><span className="tnum block text-xs text-muted-foreground">{fmtTime(e.start_at)} · {e.duration_minutes} min · {e.classes.map((c) => c.name).join(", ")}</span></span><StatusChip status={e.status} />
                </Link></li>))}</ol>
            </Panel>
            <Panel title="Recent activity" bodyClassName="p-0">
              <ul className="divide-y divide-border">{d.recent.map((e) => { const h = e.history.at(-1); return <li key={e.id} className="px-4 py-3"><Link to="/faculty/examinations/$id" params={{ id: e.id }} className="text-sm font-medium hover:underline">{e.title}</Link><p className="text-xs text-muted-foreground">{h?.note} <span className="tnum">· {fmtDateTime(h?.at)}</span></p></li>; })}</ul>
            </Panel>
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <Panel title={<span className="flex items-center gap-2">Submissions per examination <DemoBadge /></span>}><BarsChart data={d.submission_trend} unit="" name="Submissions" /></Panel>
            <Panel title={<span className="flex items-center gap-2">Average score by assessment <DemoBadge /></span>}><BarsChart data={d.class_performance} horizontal /></Panel>
          </div>
        </>
      );
    }}</QueryView>
  );
}
