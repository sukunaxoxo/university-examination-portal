/**
 * URL /student/examinations — list of assigned exams with status filters.
 */
import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { DataTable, FilterSelect, PageHeader, Pagination, SearchInput, SegmentedTabs, StatusChip, Toolbar } from "@/components/app/data";
import { EmptyState, ErrorState, NoResults, TableSkeleton } from "@/components/app/feedback";
import { studentService } from "@/services/studentService";
import type { StudentExam } from "@/types/api";
import { fmtDate, fmtTime, titleCase } from "@/lib/format";

export const Route = createFileRoute("/student/examinations/")({ component: Page });
type Tab = "ALL" | "AVAILABLE" | "UPCOMING" | "IN_PROGRESS" | "COMPLETED";
const TABS: { value: Tab; label: string }[] = [{ value: "ALL", label: "All" }, { value: "AVAILABLE", label: "Available" }, { value: "UPCOMING", label: "Upcoming" }, { value: "IN_PROGRESS", label: "In progress" }, { value: "COMPLETED", label: "Completed" }];
const TYPES = ["INTERNAL", "MIDTERM", "END_SEMESTER", "QUIZ", "PRACTICAL"].map((t) => ({ value: t, label: titleCase(t) }));

export function examAction(e: StudentExam) {
  if (e.student_state === "IN_PROGRESS") return "Continue";
  if (e.student_state === "AVAILABLE") return "Start";
  if (e.attempt && e.status === "PUBLISHED") return "View result";
  return "View";
}

function Page() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("ALL"); const [search, setSearch] = useState(""); const [subject, setSubject] = useState("ALL"); const [type, setType] = useState("ALL"); const [from, setFrom] = useState(""); const [page, setPage] = useState(1);
  const subjects = useQuery({ queryKey: ["student", "subjects"], queryFn: () => studentService.subjects() });
  const params = { state: tab, search, subject, exam_type: type, date_from: from ? new Date(from).toISOString() : "", page };
  const q = useQuery({ queryKey: ["student", "examinations", params], queryFn: () => studentService.examinations(params), placeholderData: keepPreviousData });
  const reset = () => { setSearch(""); setSubject("ALL"); setType("ALL"); setFrom(""); setPage(1); };
  const filtered = search || subject !== "ALL" || type !== "ALL" || from;
  return (
    <>
      <PageHeader title="Examinations" subtitle="Examinations assigned to your class. Availability and deadlines are set by the university server." crumbs={[{ label: "Overview", to: "/student/dashboard" }, { label: "Examinations" }]} />
      <SegmentedTabs label="Examination status" value={tab} onChange={(v) => { setTab(v); setPage(1); }} options={TABS} />
      <Toolbar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search examination or subject" />
        <FilterSelect label="Subject" value={subject} onChange={(v) => { setSubject(v); setPage(1); }} options={(subjects.data ?? []).map((s) => ({ value: s.id, label: s.name }))} />
        <FilterSelect label="Type" value={type} onChange={(v) => { setType(v); setPage(1); }} options={TYPES} />
        <label className="flex h-10 items-center gap-2 rounded-md border border-input bg-card px-3 text-sm"><span className="text-muted-foreground">From</span><input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} className="tnum bg-transparent outline-hidden" aria-label="From date" /></label>
      </Toolbar>
      {q.isPending ? <TableSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.results.length === 0 ? (filtered ? <NoResults onReset={reset} /> : <EmptyState title={`No ${tab === "ALL" ? "" : TABS.find((t) => t.value === tab)?.label.toLowerCase() + " "}examinations`} description={tab === "AVAILABLE" ? "No examination is open right now. Check the Upcoming tab for scheduled examinations." : "Examinations scheduled for your class will appear here."} />) : (
        <>
          <DataTable caption="Examinations" rows={q.data.results} rowKey={(r) => r.id} fetching={q.isFetching} onRowClick={(r) => void navigate({ to: "/student/examinations/$id", params: { id: r.id } })} mobileTitle={(r) => r.title}
            columns={[
              { key: "title", header: "Examination", mobile: false, cell: (r) => <span className="font-medium">{r.title}</span> },
              { key: "subject", header: "Subject", cell: (r) => r.subject.name },
              { key: "date", header: "Date / time", cell: (r) => <span className="tnum whitespace-nowrap">{fmtDate(r.start_at)} · {fmtTime(r.start_at)}</span> },
              { key: "dur", header: "Duration", cell: (r) => <span className="tnum">{r.duration_minutes} min</span> },
              { key: "marks", header: "Marks", cell: (r) => <span className="tnum">{r.total_marks}</span> },
              { key: "status", header: "Status", cell: (r) => <StatusChip status={r.student_state} /> },
              { key: "act", header: "Action", cell: (r) => <Button asChild size="sm" variant={r.student_state === "AVAILABLE" || r.student_state === "IN_PROGRESS" ? "default" : "outline"} className={r.student_state === "AVAILABLE" || r.student_state === "IN_PROGRESS" ? "bg-role text-role-foreground" : ""}><Link to="/student/examinations/$id" params={{ id: r.id }} onClick={(e) => e.stopPropagation()}>{examAction(r)}</Link></Button> },
            ]} />
          <Pagination page={page} count={q.data.count} onPage={setPage} />
        </>
      )}
    </>
  );
}
