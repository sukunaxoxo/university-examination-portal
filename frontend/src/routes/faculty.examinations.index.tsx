/**
 * URL /faculty/examinations — faculty's examinations list.
 */
import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FilePlus2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, FilterSelect, PageHeader, Pagination, SearchInput, SegmentedTabs, StatusChip, Toolbar } from "@/components/app/data";
import { EmptyState, ErrorState, NoResults, TableSkeleton } from "@/components/app/feedback";
import { facultyService } from "@/services/facultyService";
import type { ExamStatus } from "@/types/api";
import { fmtDate, fmtTime } from "@/lib/format";

export const Route = createFileRoute("/faculty/examinations/")({ component: Page });
const TABS: { value: ExamStatus | "ALL"; label: string }[] = [{ value: "ALL", label: "All" }, { value: "DRAFT", label: "Draft" }, { value: "SCHEDULED", label: "Scheduled" }, { value: "LIVE", label: "Live" }, { value: "COMPLETED", label: "Completed" }, { value: "EVALUATED", label: "Evaluated" }, { value: "PUBLISHED", label: "Published" }, { value: "CANCELLED", label: "Cancelled" }];

function Page() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<ExamStatus | "ALL">("ALL"); const [search, setSearch] = useState(""); const [subject, setSubject] = useState("ALL"); const [cls, setCls] = useState("ALL"); const [page, setPage] = useState(1);
  const subjects = useQuery({ queryKey: ["faculty", "subjects"], queryFn: () => facultyService.subjects() });
  const classes = useQuery({ queryKey: ["faculty", "classes"], queryFn: () => facultyService.classes() });
  const params = { status, search, subject, class: cls, page };
  const q = useQuery({ queryKey: ["faculty", "examinations", params], queryFn: () => facultyService.examinations(params), placeholderData: keepPreviousData });
  return (
    <>
      <PageHeader title="Examinations" subtitle="Examinations you own or that cover your assigned subjects and classes." crumbs={[{ label: "Overview", to: "/faculty/dashboard" }, { label: "Examinations" }]} actions={<Button asChild className="bg-role text-role-foreground"><Link to="/faculty/examinations/create"><FilePlus2 /> Create examination</Link></Button>} />
      <SegmentedTabs label="Status" value={status} onChange={(v) => { setStatus(v); setPage(1); }} options={TABS} />
      <Toolbar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search examinations" />
        <FilterSelect label="Subject" value={subject} onChange={(v) => { setSubject(v); setPage(1); }} options={(subjects.data ?? []).map((s) => ({ value: s.id, label: s.code ?? s.name }))} />
        <FilterSelect label="Class" value={cls} onChange={(v) => { setCls(v); setPage(1); }} options={(classes.data ?? []).map((c) => ({ value: c.id, label: c.name }))} />
      </Toolbar>
      {q.isPending ? <TableSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.results.length === 0 ? (search || subject !== "ALL" || cls !== "ALL" ? <NoResults onReset={() => { setSearch(""); setSubject("ALL"); setCls("ALL"); }} /> : <EmptyState title="No examinations here" description="Create an examination to get started." action={<Button asChild><Link to="/faculty/examinations/create">Create examination</Link></Button>} />) : (
        <>
          <DataTable caption="Examinations" rows={q.data.results} rowKey={(r) => r.id} fetching={q.isFetching} mobileTitle={(r) => r.title} onRowClick={(r) => void navigate({ to: "/faculty/examinations/$id", params: { id: r.id } })}
            columns={[
              { key: "t", header: "Exam", mobile: false, cell: (r) => <span className="font-medium">{r.title}</span> },
              { key: "s", header: "Subject", cell: (r) => r.subject.code },
              { key: "c", header: "Class", cell: (r) => r.classes.map((c) => c.name).join(", ") },
              { key: "d", header: "Scheduled", cell: (r) => <span className="tnum whitespace-nowrap">{fmtDate(r.start_at)} · {fmtTime(r.start_at)}</span> },
              { key: "du", header: "Duration", cell: (r) => <span className="tnum">{r.duration_minutes} min</span> },
              { key: "sub", header: "Submissions", cell: (r) => <span className="tnum">{r.submitted_count}/{r.assigned_count}</span> },
              { key: "st", header: "Status", cell: (r) => <StatusChip status={r.status} /> },
              { key: "a", header: "Actions", cell: (r) => <Button asChild size="sm" variant="outline"><Link to="/faculty/examinations/$id" params={{ id: r.id }} onClick={(e) => e.stopPropagation()}>Open</Link></Button> },
            ]} />
          <Pagination page={page} count={q.data.count} onPage={setPage} />
        </>
      )}
    </>
  );
}
