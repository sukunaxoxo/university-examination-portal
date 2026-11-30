/**
 * URL /student/history — all past attempts.
 */
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Dumbbell, FileText } from "lucide-react";
import { FilterSelect, PageHeader, Pagination, SearchInput, StatusChip, Toolbar } from "@/components/app/data";
import { EmptyState, ErrorState, NoResults, TableSkeleton } from "@/components/app/feedback";
import { studentService } from "@/services/studentService";
import { fmtDate, fmtTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/student/history")({ component: Page });

function Page() {
  const [search, setSearch] = useState(""); const [activity, setActivity] = useState("ALL"); const [subject, setSubject] = useState("ALL"); const [page, setPage] = useState(1);
  const subjects = useQuery({ queryKey: ["student", "subjects"], queryFn: () => studentService.subjects() });
  const params = { search, activity, subject, page };
  const q = useQuery({ queryKey: ["student", "history", params], queryFn: () => studentService.history(params), placeholderData: keepPreviousData });
  return (
    <>
      <PageHeader title="History" subtitle="Every examination and practice attempt, newest first." crumbs={[{ label: "Overview", to: "/student/dashboard" }, { label: "History" }]} />
      <Toolbar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search activity" />
        <FilterSelect label="Activity" value={activity} onChange={(v) => { setActivity(v); setPage(1); }} options={[{ value: "EXAMINATION", label: "Examinations" }, { value: "PRACTICE", label: "Practice" }]} />
        <FilterSelect label="Subject" value={subject} onChange={(v) => { setSubject(v); setPage(1); }} options={(subjects.data ?? []).map((x) => ({ value: x.id, label: x.name }))} />
      </Toolbar>
      {q.isPending ? <TableSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.results.length === 0 ? (search || activity !== "ALL" || subject !== "ALL" ? <NoResults onReset={() => { setSearch(""); setActivity("ALL"); setSubject("ALL"); }} /> : <EmptyState title="No activity yet" description="Your examination and practice attempts will be listed here." />) : (
        <>
          <ol className="relative space-y-3 border-l-2 border-border pl-6">
            {q.data.results.map((h, i) => (
              <li key={h.id} className="rise-in relative" style={{ animationDelay: `${i * 35}ms` }}>
                <span className={cn("absolute -left-[33px] top-3 grid h-6 w-6 place-items-center rounded-full border-2 border-background", h.activity === "EXAMINATION" ? "bg-role text-role-foreground" : "bg-lime text-ink")}>{h.activity === "EXAMINATION" ? <FileText className="h-3 w-3" /> : <Dumbbell className="h-3 w-3" />}</span>
                <div className="grid gap-2 rounded-lg border border-border bg-card p-3 shadow-panel sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:items-center">
                  <div className="tnum text-xs text-muted-foreground">{fmtDate(h.at)}<br />{fmtTime(h.at)}</div>
                  <div className="min-w-0">{h.link ? <Link to={h.link} className="font-medium hover:underline">{h.title}</Link> : <span className="font-medium">{h.title}</span>}<div className="text-xs text-muted-foreground">{h.activity === "EXAMINATION" ? "Examination" : "Practice"} · {h.subject.name}</div></div>
                  <div className="flex items-center gap-3"><StatusChip status={h.status} /><span className="tnum w-14 text-right text-sm font-semibold">{h.score ?? "—"}</span></div>
                </div>
              </li>
            ))}
          </ol>
          <Pagination page={page} count={q.data.count} onPage={setPage} />
        </>
      )}
    </>
  );
}
