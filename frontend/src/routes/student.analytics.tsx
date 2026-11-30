/**
 * URL /student/analytics — personal performance charts.
 */
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { TrendingDown, TrendingUp } from "lucide-react";
import { FilterSelect, MetricCard, PageHeader, Panel, QueryView, Toolbar } from "@/components/app/data";
import { BarsChart, TrendChart } from "@/components/app/charts";
import { DemoBadge } from "@/components/app/feedback";
import { studentService } from "@/services/studentService";

export const Route = createFileRoute("/student/analytics")({ component: Page });

function Page() {
  const [subject, setSubject] = useState("ALL"); const [range, setRange] = useState("ALL");
  const subjects = useQuery({ queryKey: ["student", "subjects"], queryFn: () => studentService.subjects() });
  const q = useQuery({ queryKey: ["student", "analytics", subject, range], queryFn: () => studentService.analytics({ subject, range }), placeholderData: keepPreviousData });
  return (
    <>
      <PageHeader title="Performance" subtitle="Calculated only from your published results. No predictions or generated advice." crumbs={[{ label: "Overview", to: "/student/dashboard" }, { label: "Performance" }]} actions={<DemoBadge />} />
      <Toolbar>
        <FilterSelect label="Subject" value={subject} onChange={setSubject} options={(subjects.data ?? []).map((x) => ({ value: x.id, label: x.name }))} />
        <FilterSelect label="Range" value={range} onChange={setRange} allLabel="Whole year" options={[{ value: "90", label: "Last 90 days" }]} />
      </Toolbar>
      <QueryView query={q}>{(a) => (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><MetricCard label="Average score" value={a.average} suffix="%" accent /><MetricCard label="Accuracy" value={a.accuracy} suffix="%" hint="Correct of attempted" /><MetricCard label="Exams counted" value={a.attempts} /><MetricCard label="Practice attempts" value={a.practice_attempts} /></div>
          <div className="grid gap-4 lg:grid-cols-2"><Panel title="Score trend"><TrendChart data={a.score_trend} /></Panel><Panel title="Subject comparison"><BarsChart data={a.subject_comparison} /></Panel></div>
          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
            <Panel title="Topic performance"><BarsChart data={a.topic_performance} horizontal /></Panel>
            <div className="space-y-4">
              <Panel title={<span className="flex items-center gap-2"><TrendingUp className="h-4 w-4 text-success" /> Strengths</span>}>{a.strengths.length ? <ul className="space-y-2 text-sm">{a.strengths.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="text-sm text-muted-foreground">No topic is above 75% yet.</p>}</Panel>
              <Panel title={<span className="flex items-center gap-2"><TrendingDown className="h-4 w-4 text-coral-strong" /> Areas to improve</span>}>{a.improvements.length ? <ul className="space-y-2 text-sm">{a.improvements.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="text-sm text-muted-foreground">No topic is below 60%.</p>}</Panel>
            </div>
          </div>
        </div>
      )}</QueryView>
    </>
  );
}
