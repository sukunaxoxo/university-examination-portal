/**
 * URL /admin/dashboard — institution-wide KPIs and recent activity.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BookPlus, Megaphone, UserPlus, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MetricCard, PageHeader, Panel, QueryView, StatusChip } from "@/components/app/data";
import { BarsChart, DonutChart } from "@/components/app/charts";
import { DemoBadge } from "@/components/app/feedback";
import { adminService } from "@/services/adminService";
import { institution } from "@/config/appConfig";
import { fmtDateTime, fmtLongDay, titleCase } from "@/lib/format";

export const Route = createFileRoute("/admin/dashboard")({ component: Page });

function Page() {
  const q = useQuery({ queryKey: ["admin", "dashboard"], queryFn: () => adminService.dashboard() });
  return (
    <QueryView query={q}>{(d) => (
      <>
        <PageHeader eyebrow={fmtLongDay(new Date())} title="Institutional overview" subtitle={`${institution.name} · Academic year ${institution.academicYear}`}
          actions={<><Button asChild variant="outline"><Link to="/admin/users/create" search={{ role: "STUDENT" }}><UserPlus /> Create student</Link></Button><Button asChild variant="outline"><Link to="/admin/users/create" search={{ role: "FACULTY" }}><UserPlus /> Create faculty</Link></Button><Button asChild variant="outline"><Link to="/admin/subjects"><BookPlus /> Add subject</Link></Button><Button asChild className="bg-ink text-lime hover:bg-ink/90"><Link to="/admin/announcements"><Megaphone /> Publish announcement</Link></Button></>} />
        {d.notices.length > 0 && <div className="mb-4 space-y-2">{d.notices.map((n) => <div key={n} className="flex items-center gap-2 rounded-md border-l-4 border-lime bg-card px-3 py-2 text-sm shadow-panel"><AlertCircle className="h-4 w-4 text-ink" />{n}</div>)}</div>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <MetricCard index={0} label="Total students" value={d.metrics.students} /><MetricCard index={1} label="Active faculty" value={d.metrics.active_faculty} /><MetricCard index={2} label="Active exams" value={d.metrics.active_exams} accent hint="Scheduled or live" /><MetricCard index={3} label="Total exams" value={d.metrics.total_exams} /><MetricCard index={4} label="Pending actions" value={d.metrics.pending_actions} hint="Approvals & publication" />
        </div>
        <div className="mt-6 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Panel title={<span className="flex items-center gap-2">Student participation by examination <DemoBadge /></span>}><BarsChart data={d.participation} name="Submitted" color="var(--ink)" /></Panel>
          <Panel title="Students by department"><DonutChart data={d.department_distribution} /></Panel>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <Panel title="Examination activity" bodyClassName="p-0"><ol className="divide-y divide-border">{d.activity.map((a, i) => <li key={i} className="px-4 py-2.5"><p className="text-sm font-medium">{a.title}</p><p className="line-clamp-1 text-xs text-muted-foreground">{a.detail}</p><p className="tnum text-[11px] text-muted-foreground">{fmtDateTime(a.at)}</p></li>)}</ol></Panel>
          <Panel title="Recent users" action={<Link to="/admin/users" className="text-xs font-semibold hover:underline">All users</Link>} bodyClassName="p-0"><ul className="divide-y divide-border">{d.recent_users.map((u) => <li key={u.id}><Link to="/admin/users/$id" params={{ id: u.id }} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-2.5 hover:bg-accent"><span className="min-w-0"><span className="block truncate text-sm font-medium">{u.full_name}</span><span className="tnum text-xs text-muted-foreground">{titleCase(u.role)} · {u.identifier}</span></span><StatusChip status={u.status} /></Link></li>)}</ul></Panel>
          <Panel title="Recent audit events" action={<Link to="/admin/audit-logs" className="text-xs font-semibold hover:underline">Audit log</Link>} bodyClassName="p-0"><ul className="divide-y divide-border">{d.recent_audit.map((l) => <li key={l.id} className="px-4 py-2.5"><div className="flex items-center justify-between gap-2"><code className="text-xs">{l.action}</code><StatusChip status={l.outcome} /></div><p className="truncate text-xs text-muted-foreground">{l.actor.full_name} → {l.target_label}</p><p className="tnum text-[11px] text-muted-foreground">{fmtDateTime(l.timestamp)}</p></li>)}</ul></Panel>
        </div>
      </>
    )}</QueryView>
  );
}
