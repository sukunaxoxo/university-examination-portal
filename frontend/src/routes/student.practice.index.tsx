/**
 * URL /student/practice — practice quizzes catalogue.
 */
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Clock, ListChecks } from "lucide-react";
import { FilterSelect, PageHeader, Pagination, Panel, SearchInput, StatusChip, Toolbar } from "@/components/app/data";
import { CardsSkeleton, EmptyState, ErrorState, NoResults } from "@/components/app/feedback";
import { studentService } from "@/services/studentService";
import { fmtDate } from "@/lib/format";

export const Route = createFileRoute("/student/practice/")({ component: Page });
const DIFF = [{ value: "EASY", label: "Easy" }, { value: "MEDIUM", label: "Medium" }, { value: "HARD", label: "Hard" }];

function Page() {
  const [search, setSearch] = useState(""); const [subject, setSubject] = useState("ALL"); const [difficulty, setDifficulty] = useState("ALL"); const [count, setCount] = useState("ALL"); const [page, setPage] = useState(1);
  const subjects = useQuery({ queryKey: ["student", "subjects"], queryFn: () => studentService.subjects() });
  const params = { search, subject, difficulty, question_count: count, page };
  const q = useQuery({ queryKey: ["student", "practice", params], queryFn: () => studentService.practiceList(params), placeholderData: keepPreviousData });
  const reset = () => { setSearch(""); setSubject("ALL"); setDifficulty("ALL"); setCount("ALL"); };
  return (
    <>
      <PageHeader title="Practice" subtitle="Self-paced quizzes by topic. Practice never affects your official results." crumbs={[{ label: "Overview", to: "/student/dashboard" }, { label: "Practice" }]} />
      <Toolbar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search by title or topic" />
        <FilterSelect label="Subject" value={subject} onChange={setSubject} options={(subjects.data ?? []).map((s) => ({ value: s.id, label: s.name }))} />
        <FilterSelect label="Difficulty" value={difficulty} onChange={setDifficulty} options={DIFF} />
        <FilterSelect label="Length" value={count} onChange={setCount} options={[{ value: "SHORT", label: "Up to 4 questions" }, { value: "LONG", label: "5 or more" }]} />
      </Toolbar>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          {q.isPending ? <CardsSkeleton count={6} /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.results.length === 0 ? (search || subject !== "ALL" || difficulty !== "ALL" || count !== "ALL" ? <NoResults onReset={reset} /> : <EmptyState title="No practice quizzes yet" description="Your faculty haven't published practice quizzes for your subjects." />) : (
            <>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {q.data.results.map((p, i) => (
                  <li key={p.id} className="rise-in" style={{ animationDelay: `${i * 45}ms` }}>
                    <Link to="/student/practice/$id" params={{ id: p.id }} className="press group flex h-full flex-col rounded-lg border border-border bg-card p-4 shadow-panel transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-role/40">
                      <div className="flex items-center justify-between"><span className="text-xs font-semibold uppercase tracking-wider text-role">{p.subject.code}</span><StatusChip status={p.difficulty} /></div>
                      <h2 className="mt-2 font-display text-lg font-semibold leading-snug group-hover:underline">{p.title}</h2>
                      <p className="text-sm text-muted-foreground">{p.topic}</p>
                      <div className="tnum mt-auto flex gap-4 pt-4 text-xs text-muted-foreground"><span className="flex items-center gap-1"><ListChecks className="h-3.5 w-3.5" />{p.question_count} questions</span><span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" />~{p.estimated_minutes} min</span></div>
                    </Link>
                  </li>
                ))}
              </ul>
              <Pagination page={page} count={q.data.count} pageSize={9} onPage={setPage} />
            </>
          )}
        </div>
        <Panel title="Recent practice" bodyClassName="p-0">
          {q.data?.recent.length ? <ul className="divide-y divide-border">{q.data.recent.map((r, i) => <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 px-4 py-3 text-sm"><span className="min-w-0"><span className="block truncate font-medium">{r.quiz_title}</span><span className="tnum text-xs text-muted-foreground">{fmtDate(r.at)}</span></span><span className="tnum font-semibold">{r.score}/{r.total}</span></li>)}</ul> : <p className="p-4 text-sm text-muted-foreground">No practice attempts yet.</p>}
        </Panel>
      </div>
    </>
  );
}
