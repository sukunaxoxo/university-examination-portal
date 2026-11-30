/**
 * URL /faculty/questions — question bank with search/filters.
 */
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, DataTable, FilterSelect, PageHeader, Pagination, SearchInput, StatusChip, Toolbar } from "@/components/app/data";
import { EmptyState, ErrorState, NoResults, TableSkeleton } from "@/components/app/feedback";
import { facultyService } from "@/services/facultyService";
import { useSession } from "@/hooks/useSession";
import type { Question } from "@/types/api";
import { errorMessage } from "@/lib/api/errors";
import { fmtDate, titleCase } from "@/lib/format";

export const Route = createFileRoute("/faculty/questions/")({ component: Page });

function Page() {
  const qc = useQueryClient();
  const me = useSession().data;
  const [f, setF] = useState({ search: "", subject: "ALL", difficulty: "ALL", question_type: "ALL", status: "ALL", owner: "ALL", topic: "" });
  const [page, setPage] = useState(1);
  const [del, setDel] = useState<Question | null>(null);
  const set = (k: keyof typeof f) => (v: string) => { setF((x) => ({ ...x, [k]: v })); setPage(1); };
  const subjects = useQuery({ queryKey: ["faculty", "subjects"], queryFn: () => facultyService.subjects() });
  const q = useQuery({ queryKey: ["faculty", "questions", f, page], queryFn: () => facultyService.questions({ ...f, page }), placeholderData: keepPreviousData });
  const remove = useMutation({ mutationFn: (id: string) => facultyService.deleteQuestion(id), onSuccess: () => { toast.success("Question deleted"); setDel(null); void qc.invalidateQueries({ queryKey: ["faculty", "questions"] }); }, onError: (e) => { toast.error(errorMessage(e)); setDel(null); } });
  const filtered = Object.entries(f).some(([k, v]) => (k === "search" || k === "topic" ? v !== "" : v !== "ALL"));
  return (
    <>
      <PageHeader title="Question bank" subtitle="Questions for your assigned subjects. You can edit or delete only the questions you own." crumbs={[{ label: "Overview", to: "/faculty/dashboard" }, { label: "Question bank" }]} actions={<Button asChild className="bg-role text-role-foreground"><Link to="/faculty/questions/create"><Plus /> Add question</Link></Button>} />
      <Toolbar>
        <SearchInput value={f.search} onChange={set("search")} placeholder="Search question text" />
        <SearchInput value={f.topic} onChange={set("topic")} placeholder="Topic" label="Filter by topic" />
        <FilterSelect label="Subject" value={f.subject} onChange={set("subject")} options={(subjects.data ?? []).map((s) => ({ value: s.id, label: s.code ?? s.name }))} />
        <FilterSelect label="Difficulty" value={f.difficulty} onChange={set("difficulty")} options={["EASY", "MEDIUM", "HARD"].map((d) => ({ value: d, label: titleCase(d) }))} />
        <FilterSelect label="Type" value={f.question_type} onChange={set("question_type")} options={["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SHORT_ANSWER"].map((d) => ({ value: d, label: titleCase(d) }))} />
        <FilterSelect label="Status" value={f.status} onChange={set("status")} options={[{ value: "ACTIVE", label: "Active" }, { value: "INACTIVE", label: "Inactive" }]} />
        <FilterSelect label="Owner" value={f.owner} onChange={set("owner")} allLabel="Everyone" options={[{ value: "MINE", label: "Mine only" }]} />
      </Toolbar>
      {q.isPending ? <TableSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.results.length === 0 ? (filtered ? <NoResults onReset={() => setF({ search: "", subject: "ALL", difficulty: "ALL", question_type: "ALL", status: "ALL", owner: "ALL", topic: "" })} /> : <EmptyState title="Your question bank is empty" description="Add questions to reuse them across examinations and practice quizzes." action={<Button asChild><Link to="/faculty/questions/create">Add question</Link></Button>} />) : (
        <>
          <DataTable caption="Questions" rows={q.data.results} rowKey={(r) => r.id} fetching={q.isFetching} mobileTitle={(r) => <span className="line-clamp-2">{r.question_text}</span>}
            columns={[
              { key: "q", header: "Question", mobile: false, className: "max-w-sm", cell: (r) => <span className="line-clamp-2">{r.question_text}</span> },
              { key: "s", header: "Subject", cell: (r) => r.subject.code },
              { key: "t", header: "Topic", cell: (r) => r.topic },
              { key: "ty", header: "Type", cell: (r) => <span className="whitespace-nowrap text-xs">{titleCase(r.question_type)}</span> },
              { key: "d", header: "Difficulty", cell: (r) => <StatusChip status={r.difficulty} /> },
              { key: "o", header: "Owner", cell: (r) => <span className="flex items-center gap-1 whitespace-nowrap text-xs">{r.owner.id === me?.id ? <><UserRound className="h-3 w-3 text-role" /> You</> : r.owner.full_name}</span> },
              { key: "st", header: "Status", cell: (r) => <StatusChip status={r.is_active ? "ACTIVE" : "INACTIVE"} /> },
              { key: "u", header: "Updated", cell: (r) => <span className="tnum whitespace-nowrap">{fmtDate(r.updated_at)}</span> },
              { key: "a", header: "Actions", cell: (r) => r.owner.id === me?.id ? <div className="flex gap-1"><Button asChild size="icon" variant="ghost" className="h-9 w-9"><Link to="/faculty/questions/$id/edit" params={{ id: r.id }} aria-label="Edit question"><Pencil /></Link></Button><Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Delete question" onClick={() => setDel(r)}><Trash2 /></Button></div> : <span className="text-xs text-muted-foreground">View only</span> },
            ]} />
          <Pagination page={page} count={q.data.count} onPage={setPage} />
        </>
      )}
      <p className="mt-3 text-xs text-muted-foreground">Bulk import is not offered until the backend import endpoint is enabled.</p>
      <ConfirmDialog open={!!del} onOpenChange={(o) => !o && setDel(null)} destructive title="Delete this question?" confirmLabel="Delete" pending={remove.isPending} onConfirm={() => del && remove.mutate(del.id)} description={<>{del?.usage_count ? "This question is used in examinations and can't be deleted — deactivate it instead." : "This permanently removes the question from your bank."}<p className="mt-2 line-clamp-3 italic">{del?.question_text}</p></>} />
    </>
  );
}
