/**
 * URL /student/results — published results list.
 */
import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { DataTable, FilterSelect, MetricCard, PageHeader, Pagination, SearchInput, StatusChip, Toolbar } from "@/components/app/data";
import { EmptyState, ErrorState, NoResults, TableSkeleton } from "@/components/app/feedback";
import { studentService } from "@/services/studentService";
import { fmtDate, fmtPct } from "@/lib/format";

export const Route = createFileRoute("/student/results/")({ component: Page });

function Page() {
  const navigate = useNavigate();
  const [search, setSearch] = useState(""); const [subject, setSubject] = useState("ALL"); const [status, setStatus] = useState("ALL"); const [page, setPage] = useState(1);
  const subjects = useQuery({ queryKey: ["student", "subjects"], queryFn: () => studentService.subjects() });
  const params = { search, subject, status, page };
  const q = useQuery({ queryKey: ["student", "results", params], queryFn: () => studentService.results(params), placeholderData: keepPreviousData });
  const s = q.data?.summary;
  return (
    <>
      <PageHeader title="Results" subtitle="Scores are visible only after faculty publish them." crumbs={[{ label: "Overview", to: "/student/dashboard" }, { label: "Results" }]} />
      {s && <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4"><MetricCard label="Published" value={s.published} /><MetricCard label="Average" value={Math.round(s.average ?? 0)} suffix="%" accent /><MetricCard label="Best" value={Math.round(s.best ?? 0)} suffix="%" /><MetricCard label="Recent trend" value={Math.round(s.trend ?? 0)} suffix=" pts" hint="Latest vs previous result" /></div>}
      <Toolbar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search examination" />
        <FilterSelect label="Subject" value={subject} onChange={(v) => { setSubject(v); setPage(1); }} options={(subjects.data ?? []).map((x) => ({ value: x.id, label: x.name }))} />
        <FilterSelect label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: "PUBLISHED", label: "Published" }, { value: "PENDING", label: "Awaiting publication" }]} />
        <FilterSelect label="Period" value="ALL" onChange={() => undefined} options={[]} allLabel="Semester 5 · 2026-2027" />
      </Toolbar>
      {q.isPending ? <TableSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.results.length === 0 ? (search || subject !== "ALL" || status !== "ALL" ? <NoResults onReset={() => { setSearch(""); setSubject("ALL"); setStatus("ALL"); }} /> : <EmptyState title="No results yet" description="Results appear after you submit an examination." />) : (
        <>
          <DataTable caption="Results" rows={q.data.results} rowKey={(r) => r.id} fetching={q.isFetching} mobileTitle={(r) => r.examination.title} onRowClick={(r) => void navigate({ to: "/student/results/$id", params: { id: r.id } })}
            columns={[
              { key: "exam", header: "Examination", mobile: false, cell: (r) => <span className="font-medium">{r.examination.title}</span> },
              { key: "subject", header: "Subject", cell: (r) => r.subject.name },
              { key: "date", header: "Date", cell: (r) => <span className="tnum whitespace-nowrap">{fmtDate(r.exam_date)}</span> },
              { key: "score", header: "Score", cell: (r) => (r.score === null ? <span className="text-muted-foreground">—</span> : <span className="tnum font-semibold">{r.score}</span>) },
              { key: "max", header: "Max", cell: (r) => <span className="tnum">{r.maximum_marks}</span> },
              { key: "pct", header: "%", cell: (r) => <span className="tnum">{fmtPct(r.percentage)}</span> },
              { key: "grade", header: "Grade", cell: (r) => r.grade ?? "—" },
              { key: "status", header: "Status", cell: (r) => <StatusChip status={r.publication_status === "PENDING" ? "AWAITING_PUBLICATION" : r.publication_status} /> },
              { key: "act", header: "", cell: (r) => <Button asChild size="sm" variant="outline"><Link to="/student/results/$id" params={{ id: r.id }} onClick={(e) => e.stopPropagation()}>View</Link></Button> },
            ]} />
          <Pagination page={page} count={q.data.count} onPage={setPage} />
        </>
      )}
    </>
  );
}
