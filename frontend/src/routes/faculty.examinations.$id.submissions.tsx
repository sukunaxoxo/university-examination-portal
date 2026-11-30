/**
 * URL /faculty/examinations/:id/submissions — submissions list and manual evaluation.
 */
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { DataTable, FilterSelect, MetricCard, PageHeader, Pagination, SearchInput, StatusChip, Toolbar } from "@/components/app/data";
import { EmptyState, ErrorState, NoResults, TableSkeleton } from "@/components/app/feedback";
import { facultyService } from "@/services/facultyService";
import { fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/faculty/examinations/$id/submissions")({ component: Page });

function Page() {
  const { id } = Route.useParams();
  const [search, setSearch] = useState(""); const [status, setStatus] = useState("ALL"); const [page, setPage] = useState(1);
  const exam = useQuery({ queryKey: ["faculty", "examination", id], queryFn: () => facultyService.examination(id) });
  const q = useQuery({ queryKey: ["faculty", "submissions", id, search, status, page], queryFn: () => facultyService.submissions(id, { search, status, page }), placeholderData: keepPreviousData });
  const s = q.data?.summary;
  return (
    <>
      <PageHeader title="Submissions" subtitle={exam.data?.title} crumbs={[{ label: "Examinations", to: "/faculty/examinations" }, { label: exam.data?.subject.code ?? "Exam", to: `/faculty/examinations/${id}` }, { label: "Submissions" }]} />
      {s && <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5"><MetricCard label="Assigned" value={s.assigned} /><MetricCard label="Started" value={s.started} /><MetricCard label="Submitted" value={s.submitted} accent /><MetricCard label="Not started" value={s.not_started} /><MetricCard label="Manual evaluation" value={s.pending_manual} /></div>}
      <Toolbar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Student name or roll number" />
        <FilterSelect label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={[{ value: "NOT_STARTED", label: "Not started" }, { value: "IN_PROGRESS", label: "In progress" }, { value: "SUBMITTED", label: "Submitted" }, { value: "AUTO_SUBMITTED", label: "Auto-submitted" }, { value: "EVALUATED", label: "Evaluated" }]} />
      </Toolbar>
      {q.isPending ? <TableSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.results.length === 0 ? (search || status !== "ALL" ? <NoResults onReset={() => { setSearch(""); setStatus("ALL"); }} /> : <EmptyState title="No students assigned" description="No active students are enrolled in the target classes." />) : (
        <>
          <DataTable caption="Submissions" rows={q.data.results} rowKey={(r) => r.id} fetching={q.isFetching} mobileTitle={(r) => r.student.full_name}
            columns={[
              { key: "n", header: "Student", mobile: false, cell: (r) => <span className="font-medium">{r.student.full_name}</span> },
              { key: "r", header: "Roll number", cell: (r) => <span className="tnum">{r.student.roll_number}</span> },
              { key: "c", header: "Class", cell: (r) => r.class_name },
              { key: "s", header: "Started", cell: (r) => <span className="tnum whitespace-nowrap">{fmtDateTime(r.started_at)}</span> },
              { key: "sb", header: "Submitted", cell: (r) => <span className="tnum whitespace-nowrap">{fmtDateTime(r.submitted_at)}</span> },
              { key: "st", header: "Status", cell: (r) => <span className="flex flex-wrap gap-1"><StatusChip status={r.status} />{r.needs_manual && <StatusChip status="PENDING" label="Manual" />}</span> },
              { key: "sc", header: "Score", cell: (r) => <span className="tnum">{r.score ?? "—"}</span> },
            ]} />
          <Pagination page={page} count={q.data.count} onPage={setPage} />
        </>
      )}
    </>
  );
}
