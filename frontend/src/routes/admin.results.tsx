/**
 * URL /admin/results — results across exams, publication control.
 */
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, FilterSelect, PageHeader, Panel, QueryView, StatusChip, Toolbar } from "@/components/app/data";
import { BarsChart, DonutChart } from "@/components/app/charts";
import { NoResults } from "@/components/app/feedback";
import { adminService } from "@/services/adminService";
import { exportCsv } from "@/lib/exportCsv";

export const Route = createFileRoute("/admin/results")({ component: Page });

function Page() {
  const [f, setF] = useState({ department: "ALL", subject: "ALL", class: "ALL", status: "ALL" });
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const look = useQuery({ queryKey: ["admin", "lookups"], queryFn: () => adminService.lookups() });
  const q = useQuery({ queryKey: ["admin", "results", f], queryFn: () => adminService.results(f), placeholderData: keepPreviousData });
  return (
    <>
      <PageHeader title="Results oversight" subtitle="Aggregate outcomes and publication status. Unpublished scores are never shown to students." crumbs={[{ label: "Overview", to: "/admin/dashboard" }, { label: "Results" }]}
        actions={q.data && q.data.rows.length > 0 ? <Button variant="outline" onClick={() => exportCsv("results-summary.csv", q.data.rows.map((r) => ({ examination: r.title, subject: r.subject.code ?? r.subject.name, department: r.department.code ?? "", classes: r.class_names.join(" "), status: r.publication_status, candidates: r.candidates, average_pct: r.average, pass_rate_pct: r.pass_rate })))}><Download /> Export summary</Button> : undefined} />
      <Toolbar>
        <FilterSelect label="Department" value={f.department} onChange={set("department")} options={(look.data?.departments ?? []).map((d) => ({ value: d.id, label: d.code }))} />
        <FilterSelect label="Subject" value={f.subject} onChange={set("subject")} options={(look.data?.subjects ?? []).map((s) => ({ value: s.id, label: s.code }))} />
        <FilterSelect label="Class" value={f.class} onChange={set("class")} options={(look.data?.classes ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect label="Publication" value={f.status} onChange={set("status")} options={[{ value: "PUBLISHED", label: "Published" }, { value: "PENDING", label: "Awaiting publication" }]} />
      </Toolbar>
      <QueryView query={q}>{(r) => (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]"><Panel title="Average score by department"><BarsChart data={r.department_averages} color="var(--ink)" /></Panel><Panel title="Release status"><DonutChart data={r.status_counts} /></Panel></div>
          {r.rows.length === 0 ? <NoResults onReset={() => setF({ department: "ALL", subject: "ALL", class: "ALL", status: "ALL" })} /> : <DataTable caption="Result summary" rows={r.rows} rowKey={(x) => x.examination_id} mobileTitle={(x) => x.title} columns={[
            { key: "t", header: "Examination", mobile: false, cell: (x) => <Link to="/admin/examinations/$id" params={{ id: x.examination_id }} className="font-medium hover:underline">{x.title}</Link> },
            { key: "d", header: "Dept", cell: (x) => x.department.code },
            { key: "c", header: "Classes", cell: (x) => x.class_names.join(", ") },
            { key: "n", header: "Candidates", cell: (x) => <span className="tnum">{x.candidates}</span> },
            { key: "a", header: "Average", cell: (x) => <span className="tnum">{x.average}%</span> },
            { key: "p", header: "Pass rate", cell: (x) => <span className="tnum">{x.pass_rate}%</span> },
            { key: "s", header: "Release", cell: (x) => <StatusChip status={x.publication_status === "PENDING" ? "AWAITING_PUBLICATION" : x.publication_status} /> },
          ]} />}
          <p className="text-xs text-muted-foreground">Student-level scores are available to the owning faculty. Administrator student-level access follows institutional policy configured on the backend.</p>
        </div>
      )}</QueryView>
    </>
  );
}
