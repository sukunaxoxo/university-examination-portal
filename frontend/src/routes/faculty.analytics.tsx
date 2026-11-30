/**
 * URL /faculty/analytics — class/exam performance analytics.
 */
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FilterSelect, MetricCard, PageHeader, Panel, QueryView, Toolbar } from "@/components/app/data";
import { BarsChart, TrendChart } from "@/components/app/charts";
import { DemoBadge } from "@/components/app/feedback";
import { facultyService } from "@/services/facultyService";
import { exportCsv } from "@/lib/exportCsv";

export const Route = createFileRoute("/faculty/analytics")({ component: Page });

function Page() {
  const [subject, setSubject] = useState("ALL"); const [cls, setCls] = useState("ALL");
  const subjects = useQuery({ queryKey: ["faculty", "subjects"], queryFn: () => facultyService.subjects() });
  const classes = useQuery({ queryKey: ["faculty", "classes"], queryFn: () => facultyService.classes() });
  const q = useQuery({ queryKey: ["faculty", "analytics", subject, cls], queryFn: () => facultyService.analytics({ subject, class: cls }), placeholderData: keepPreviousData });
  return (
    <>
      <PageHeader title="Analytics" subtitle="Performance across your assigned classes and subjects, from evaluated examinations only." crumbs={[{ label: "Overview", to: "/faculty/dashboard" }, { label: "Analytics" }]}
        actions={<><DemoBadge />{q.data && <Button variant="outline" onClick={() => exportCsv("faculty-analytics.csv", [...q.data.score_trend.map((p) => ({ metric: "average_score", label: p.label, value: p.value })), ...q.data.class_comparison.map((p) => ({ metric: "class_average", label: p.label, value: p.value })), ...q.data.topic_performance.map((p) => ({ metric: "topic_accuracy", label: p.label, value: p.value }))])}><Download /> Export report</Button>}</>} />
      <Toolbar>
        <FilterSelect label="Subject" value={subject} onChange={setSubject} options={(subjects.data ?? []).map((s) => ({ value: s.id, label: s.code ?? s.name }))} />
        <FilterSelect label="Class" value={cls} onChange={setCls} options={(classes.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect label="Period" value="ALL" onChange={() => undefined} allLabel="Semester 5 · 2026-2027" options={[]} />
      </Toolbar>
      <QueryView query={q}>{(a) => (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><MetricCard label="Overall average" value={a.overall_average} suffix="%" accent /><MetricCard label="Participation" value={a.participation_rate} suffix="%" /><MetricCard label="Assessments" value={a.score_trend.length} /><MetricCard label="Classes" value={a.class_comparison.length} /></div>
          <div className="grid gap-4 lg:grid-cols-2"><Panel title="Average score trend"><TrendChart data={a.score_trend} /></Panel><Panel title="Class comparison"><BarsChart data={a.class_comparison} /></Panel></div>
          <div className="grid gap-4 lg:grid-cols-2"><Panel title="Topic accuracy (hardest first)"><BarsChart data={a.topic_performance} horizontal /></Panel><Panel title="Submission rate"><BarsChart data={a.participation} name="Submitted" /></Panel></div>
        </div>
      )}</QueryView>
    </>
  );
}
