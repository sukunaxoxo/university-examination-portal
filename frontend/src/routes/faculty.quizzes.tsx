/**
 * URL /faculty/quizzes — manage practice quizzes.
 */
import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, Pencil, Play, Plus, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DataTable, FilterSelect, PageHeader, Pagination, SearchInput, StatusChip, Toolbar } from "@/components/app/data";
import { EmptyState, ErrorState, NoResults, Spinner, TableSkeleton } from "@/components/app/feedback";
import { facultyService } from "@/services/facultyService";
import type { Difficulty, PracticeQuiz } from "@/types/api";
import { errorMessage, isApiError } from "@/lib/api/errors";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/faculty/quizzes")({ component: Page });

function Page() {
  const qc = useQueryClient();
  const [search, setSearch] = useState(""); const [subject, setSubject] = useState("ALL"); const [status, setStatus] = useState("ALL"); const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<PracticeQuiz | "new" | null>(null);
  const subjects = useQuery({ queryKey: ["faculty", "subjects"], queryFn: () => facultyService.subjects() });
  const q = useQuery({ queryKey: ["faculty", "quizzes", search, subject, status, page], queryFn: () => facultyService.quizzes({ search, subject, status, page }), placeholderData: keepPreviousData });
  const setSt = useMutation({ mutationFn: ({ id, s }: { id: string; s: PracticeQuiz["status"] }) => facultyService.setQuizStatus(id, s), onSuccess: (p) => { toast.success(`${p.title} is now ${p.status.toLowerCase()}`); void qc.invalidateQueries({ queryKey: ["faculty", "quizzes"] }); }, onError: (e) => toast.error(errorMessage(e)) });
  return (
    <>
      <PageHeader title="Practice quizzes" subtitle="Self-paced quizzes for your students. Practice never affects official results." crumbs={[{ label: "Overview", to: "/faculty/dashboard" }, { label: "Quizzes" }]} actions={<Button className="bg-role text-role-foreground" onClick={() => setEditing("new")}><Plus /> New quiz</Button>} />
      <Toolbar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search title or topic" />
        <FilterSelect label="Subject" value={subject} onChange={setSubject} options={(subjects.data ?? []).map((s) => ({ value: s.id, label: s.code ?? s.name }))} />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: "DRAFT", label: "Draft" }, { value: "ACTIVE", label: "Active" }, { value: "ARCHIVED", label: "Archived" }]} />
      </Toolbar>
      {q.isPending ? <TableSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.results.length === 0 ? (search || subject !== "ALL" || status !== "ALL" ? <NoResults onReset={() => { setSearch(""); setSubject("ALL"); setStatus("ALL"); }} /> : <EmptyState title="No quizzes yet" description="Create a practice quiz from your question bank." />) : (
        <>
          <DataTable caption="Quizzes" rows={q.data.results} rowKey={(r) => r.id} fetching={q.isFetching} mobileTitle={(r) => r.title} columns={[
            { key: "t", header: "Quiz", mobile: false, cell: (r) => <span className="font-medium">{r.title}<span className="block text-xs font-normal text-muted-foreground">{r.topic}</span></span> },
            { key: "s", header: "Subject", cell: (r) => r.subject.code },
            { key: "d", header: "Difficulty", cell: (r) => <StatusChip status={r.difficulty} /> },
            { key: "q", header: "Questions", cell: (r) => <span className="tnum">{r.question_count}</span> },
            { key: "u", header: "Usage", cell: (r) => <span className="tnum whitespace-nowrap">{r.attempt_count} attempts{r.average_score !== null ? ` · avg ${r.average_score}%` : ""}</span> },
            { key: "st", header: "Status", cell: (r) => <StatusChip status={r.status} /> },
            { key: "up", header: "Updated", cell: (r) => <span className="tnum">{fmtDate(r.updated_at)}</span> },
            { key: "a", header: "Actions", cell: (r) => <div className="flex gap-1"><Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Edit quiz" onClick={() => setEditing(r)}><Pencil /></Button>{r.status !== "ACTIVE" && <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Activate quiz" onClick={() => setSt.mutate({ id: r.id, s: "ACTIVE" })}><Play /></Button>}{r.status !== "ARCHIVED" && <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Archive quiz" onClick={() => setSt.mutate({ id: r.id, s: "ARCHIVED" })}><Archive /></Button>}</div> },
          ]} />
          <Pagination page={page} count={q.data.count} onPage={setPage} />
        </>
      )}
      <QuizDialog quiz={editing} onClose={() => setEditing(null)} />
    </>
  );
}

function QuizDialog({ quiz, onClose }: { quiz: PracticeQuiz | "new" | null; onClose: () => void }) {
  const qc = useQueryClient();
  const existing = quiz && quiz !== "new" ? quiz : null;
  const subjects = useQuery({ queryKey: ["faculty", "subjects"], queryFn: () => facultyService.subjects() });
  const [form, setForm] = useState({ title: "", topic: "", subject_id: "", difficulty: "MEDIUM" as Difficulty, instant_feedback: true, show_explanations: true, question_ids: [] as string[] });
  const [errs, setErrs] = useState<Record<string, string[]>>({});
  useEffect(() => { if (quiz) { setErrs({}); setForm(existing ? { title: existing.title, topic: existing.topic, subject_id: existing.subject.id, difficulty: existing.difficulty, instant_feedback: existing.instant_feedback, show_explanations: existing.show_explanations, question_ids: existing.question_ids } : { title: "", topic: "", subject_id: subjects.data?.[0]?.id ?? "", difficulty: "MEDIUM", instant_feedback: true, show_explanations: true, question_ids: [] }); } }, [quiz]); // eslint-disable-line react-hooks/exhaustive-deps
  const bank = useQuery({ queryKey: ["faculty", "questions", "bank", form.subject_id], queryFn: () => facultyService.questions({ subject: form.subject_id, status: "ACTIVE", page_size: 100 }), enabled: Boolean(form.subject_id) });
  const save = useMutation({ mutationFn: () => facultyService.saveQuiz({ ...form, ...(existing ? { id: existing.id } : {}) }), onSuccess: () => { toast.success("Quiz saved"); void qc.invalidateQueries({ queryKey: ["faculty", "quizzes"] }); onClose(); }, onError: (e) => { if (isApiError(e)) setErrs(e.details); toast.error(errorMessage(e)); } });
  return (
    <Dialog open={!!quiz} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle className="font-display text-xl">{existing ? "Edit quiz" : "New practice quiz"}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="qt">Title</Label><Input id="qt" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="h-10" />{errs["title"] && <p className="text-xs text-destructive">{errs["title"][0]}</p>}</div>
          <div className="space-y-1.5"><Label>Subject</Label><Select value={form.subject_id} onValueChange={(v) => setForm({ ...form, subject_id: v, question_ids: [] })}><SelectTrigger className="h-10" aria-label="Subject"><SelectValue placeholder="Subject" /></SelectTrigger><SelectContent>{(subjects.data ?? []).map((s) => <SelectItem key={s.id} value={s.id}>{s.code} · {s.name}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1.5"><Label htmlFor="tp">Topic</Label><Input id="tp" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} className="h-10" /></div>
          <div className="space-y-1.5"><Label>Difficulty</Label><Select value={form.difficulty} onValueChange={(v) => setForm({ ...form, difficulty: v as Difficulty })}><SelectTrigger className="h-10" aria-label="Difficulty"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="EASY">Easy</SelectItem><SelectItem value="MEDIUM">Medium</SelectItem><SelectItem value="HARD">Hard</SelectItem></SelectContent></Select></div>
          <div className="space-y-2 pt-6"><label className="flex items-center justify-between text-sm">Instant feedback<Switch checked={form.instant_feedback} onCheckedChange={(v) => setForm({ ...form, instant_feedback: v })} /></label><label className="flex items-center justify-between text-sm">Show explanations<Switch checked={form.show_explanations} onCheckedChange={(v) => setForm({ ...form, show_explanations: v })} /></label></div>
        </div>
        <fieldset className="mt-2"><legend className="text-sm font-medium">Questions <span className="tnum text-muted-foreground">({form.question_ids.length} selected)</span></legend>
          {errs["question_ids"] && <p className="text-xs text-destructive">{errs["question_ids"][0]}</p>}
          <ul className="mt-2 max-h-64 divide-y divide-border overflow-y-auto rounded-md border border-border">{(bank.data?.results ?? []).map((qq) => { const on = form.question_ids.includes(qq.id); return <li key={qq.id}><button type="button" aria-pressed={on} onClick={() => setForm({ ...form, question_ids: on ? form.question_ids.filter((x) => x !== qq.id) : [...form.question_ids, qq.id] })} className={cn("flex w-full items-start gap-2 p-2.5 text-left text-sm hover:bg-accent", on && "bg-role-soft/60")}><span className={cn("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded border", on ? "border-role bg-role text-role-foreground" : "border-input")}>{on && <Check className="h-3 w-3" />}</span>{qq.question_text}</button></li>; })}</ul>
        </fieldset>
        <DialogFooter><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => save.mutate()} disabled={save.isPending} className="bg-role text-role-foreground">{save.isPending && <Spinner />}Save quiz</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
