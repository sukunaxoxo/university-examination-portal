/**
 * URL /faculty/examinations/:id/results — result summary and publication.
 */
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, DataTable, FilterSelect, MetricCard, PageHeader, Panel, QueryView, SearchInput, StatusChip, Toolbar } from "@/components/app/data";
import { BarsChart } from "@/components/app/charts";
import { AlertBanner, NoResults } from "@/components/app/feedback";
import { facultyService } from "@/services/facultyService";
import { errorMessage } from "@/lib/api/errors";
import { exportCsv } from "@/lib/exportCsv";

export const Route = createFileRoute("/faculty/examinations/$id/results")({ component: Page });

function Page() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false); const [search, setSearch] = useState(""); const [outcome, setOutcome] = useState("ALL");
  const exam = useQuery({ queryKey: ["faculty", "examination", id], queryFn: () => facultyService.examination(id) });
  const q = useQuery({ queryKey: ["faculty", "results", id], queryFn: () => facultyService.results(id) });
  const publish = useMutation({ mutationFn: () => facultyService.publishResults(id), onSuccess: () => { toast.success("Results published to students"); setConfirm(false); void qc.invalidateQueries({ queryKey: ["faculty"] }); }, onError: (e) => { toast.error(errorMessage(e)); setConfirm(false); } });
  const status = exam.data?.status;
  return (
    <>
      <PageHeader title="Examination results" subtitle={exam.data?.title} crumbs={[{ label: "Examinations", to: "/faculty/examinations" }, { label: exam.data?.subject.code ?? "Exam", to: `/faculty/examinations/${id}` }, { label: "Results" }]}
        actions={<>{q.data && <Button variant="outline" onClick={() => exportCsv(`results-${exam.data?.subject.code ?? id}.csv`, q.data.students.map((s) => ({ roll_number: s.roll_number, name: s.full_name, class: s.class_name, score: s.score, percentage: s.percentage, grade: s.grade, outcome: s.status })))}><Download /> Export CSV</Button>}{status === "EVALUATED" && <Button className="bg-role text-role-foreground" onClick={() => setConfirm(true)}><Send /> Publish results</Button>}</>} />
      <QueryView query={q}>{(r) => {
        const rows = r.students.filter((s) => (outcome === "ALL" || s.status === outcome) && (!search || `${s.full_name} ${s.roll_number}`.toLowerCase().includes(search.toLowerCase())));
        return (
          <div className="space-y-4">
            {status === "COMPLETED" && <AlertBanner tone="warning">Evaluation isn't finalised yet. Finalise evaluation from the examination page before publishing. Short-answer responses may need manual review.</AlertBanner>}
            {r.publication_status === "PUBLISHED" ? <AlertBanner>Results are published and visible to students.</AlertBanner> : <AlertBanner>These results are hidden from students until you publish them.</AlertBanner>}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"><MetricCard label="Average" value={Math.round(r.average)} suffix={`/${r.maximum_marks}`} accent /><MetricCard label="Median" value={Math.round(r.median)} /><MetricCard label="Highest" value={r.highest} /><MetricCard label="Lowest" value={r.lowest} /><MetricCard label="Pass rate" value={Math.round(r.pass_percentage)} suffix="%" /></div>
            <div className="grid gap-4 lg:grid-cols-2"><Panel title="Score distribution"><BarsChart data={r.distribution.map((d) => ({ label: d.range, value: d.count }))} unit="" name="Students" /></Panel><Panel title="Topic performance"><BarsChart data={r.topics.map((t) => ({ label: t.topic, value: t.percentage }))} horizontal /></Panel></div>
            <Toolbar><SearchInput value={search} onChange={setSearch} placeholder="Search student" /><FilterSelect label="Outcome" value={outcome} onChange={setOutcome} options={[{ value: "PASS", label: "Pass" }, { value: "FAIL", label: "Fail" }]} /></Toolbar>
            {rows.length === 0 ? <NoResults onReset={() => { setSearch(""); setOutcome("ALL"); }} /> : <DataTable caption="Student results" rows={rows} rowKey={(s) => s.id} mobileTitle={(s) => s.full_name} columns={[
              { key: "n", header: "Student", mobile: false, cell: (s) => <span className="font-medium">{s.full_name}</span> },
              { key: "r", header: "Roll number", cell: (s) => <span className="tnum">{s.roll_number}</span> },
              { key: "c", header: "Class", cell: (s) => s.class_name },
              { key: "s", header: "Score", cell: (s) => <span className="tnum font-semibold">{s.score}/{r.maximum_marks}</span> },
              { key: "p", header: "%", cell: (s) => <span className="tnum">{s.percentage.toFixed(1)}</span> },
              { key: "g", header: "Grade", cell: (s) => s.grade },
              { key: "o", header: "Outcome", cell: (s) => <StatusChip status={s.status} /> },
            ]} />}
          </div>
        );
      }}</QueryView>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Publish results to students?" confirmLabel="Publish results" pending={publish.isPending} onConfirm={() => publish.mutate()} description="Every student in the target classes will be able to see their score and be notified. This is recorded in the audit log." />
    </>
  );
}
