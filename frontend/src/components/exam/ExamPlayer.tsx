/**
 * Exam attempt UI: question navigator, autosave, mark-for-review, submit confirmation.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Bookmark, BookmarkCheck, CheckCircle2, ChevronLeft, ChevronRight, CloudOff, Eraser, Grid3x3, Loader2, Send, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ConfirmDialog } from "@/components/app/data";
import { studentService } from "@/services/studentService";
import type { AnswerSaveItem, Attempt } from "@/types/api";
import { fmtDateTime, fmtDuration } from "@/lib/format";
import { errorMessage, isApiError } from "@/lib/api/errors";
import { cn } from "@/lib/utils";
import { QuestionBody, type AnswerValue } from "./QuestionBody";

type SaveState = "idle" | "saving" | "saved" | "failed";
interface Local extends AnswerValue { is_marked_for_review: boolean }
const rid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
const answered = (a: Local | undefined) => Boolean(a && (a.selected_option_ids.length > 0 || (a.text_answer ?? "").trim()));

export function ExamPlayer({ initial }: { initial: Attempt }) {
  const qc = useQueryClient();
  const [attempt, setAttempt] = useState(initial);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Local>>(() => Object.fromEntries(initial.questions.map((q) => [q.id, { selected_option_ids: q.answer?.selected_option_ids ?? [], text_answer: q.answer?.text_answer ?? null, is_marked_for_review: q.is_marked_for_review }])));
  const [save, setSave] = useState<SaveState>("idle");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [palette, setPalette] = useState(false);
  const pending = useRef<Record<string, AnswerSaveItem>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The server deadline is authoritative; the browser only displays the countdown using the server clock offset.
  const offset = useMemo(() => new Date(initial.server_time).getTime() - Date.now(), [initial.server_time]);
  const deadline = new Date(attempt.deadline_at).getTime();
  const [now, setNow] = useState(() => Date.now() + offset);
  const closed = attempt.status !== "IN_PROGRESS";
  const remaining = Math.max(0, (deadline - now) / 1000);

  useEffect(() => { const t = setInterval(() => setNow(Date.now() + offset), 1000); return () => clearInterval(t); }, [offset]);

  const flush = useCallback(async () => {
    const items = Object.values(pending.current);
    if (!items.length) return;
    pending.current = {};
    setSave("saving");
    try {
      const r = await studentService.saveAnswers(attempt.attempt_id, { answers: items, client_request_id: rid() });
      setSave("saved"); setSavedAt(r.saved_at);
    } catch (e) {
      for (const i of items) pending.current[i.question_id] ??= i; // keep for safe retry
      setSave("failed");
      if (isApiError(e) && e.code === "ATTEMPT_CLOSED") void refresh();
    }
  }, [attempt.attempt_id]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(async () => {
    try { const a = await studentService.attempt(attempt.attempt_id); setAttempt(a); } catch { /* shown via save state */ }
  }, [attempt.attempt_id]);

  // At the deadline the backend closes the attempt; re-read it rather than trusting the browser.
  useEffect(() => { if (!closed && remaining <= 0) { void flush().then(refresh); } }, [remaining <= 0, closed]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (Object.keys(pending.current).length || save === "saving") { e.preventDefault(); } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [save]);

  const update = (qid: string, patch: Partial<Local>, immediate: boolean) => {
    if (closed) return;
    const next = { ...(answers[qid] ?? { selected_option_ids: [], text_answer: null, is_marked_for_review: false }), ...patch };
    setAnswers((a) => ({ ...a, [qid]: next }));
    pending.current[qid] = { question_id: qid, selected_option_ids: next.selected_option_ids, text_answer: next.text_answer, is_marked_for_review: next.is_marked_for_review };
    if (timer.current) clearTimeout(timer.current);
    if (immediate) void flush(); else { setSave("idle"); timer.current = setTimeout(() => void flush(), 800); }
  };

  const submit = useMutation({
    mutationFn: async () => { await flush(); return studentService.submit(attempt.attempt_id, { confirm: true, client_request_id: rid() }); },
    onSuccess: (r) => { setAttempt((a) => ({ ...a, status: r.status, submitted_at: r.submitted_at })); setConfirm(false); void qc.invalidateQueries({ queryKey: ["student"] }); },
  });

  const q = attempt.questions[idx];
  const counts = { answered: attempt.questions.filter((x) => answered(answers[x.id])).length, review: attempt.questions.filter((x) => answers[x.id]?.is_marked_for_review).length };
  const warnLevel = remaining <= 60 ? "danger" : remaining <= 300 ? "warning" : "normal";

  if (closed) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-success" />
        <h1 className="mt-4 font-display text-3xl font-semibold">{attempt.status === "AUTO_SUBMITTED" ? "Time is up — your examination was submitted" : "Examination submitted"}</h1>
        <p className="mt-2 text-muted-foreground">{attempt.title}</p>
        <dl className="tnum mx-auto mt-6 grid max-w-sm grid-cols-2 gap-3 rounded-lg border border-border bg-card p-4 text-left text-sm">
          <div><dt className="text-xs uppercase text-muted-foreground">Submitted</dt><dd className="font-medium">{fmtDateTime(attempt.submitted_at)}</dd></div>
          <div><dt className="text-xs uppercase text-muted-foreground">Answered</dt><dd className="font-medium">{counts.answered} of {attempt.questions.length}</dd></div>
        </dl>
        <p className="mt-4 text-sm text-muted-foreground">Answers can no longer be changed. Your result will appear once it is evaluated and published.</p>
        <div className="mt-6 flex justify-center gap-2"><Button asChild><Link to="/student/examinations">Back to examinations</Link></Button><Button asChild variant="outline"><Link to="/student/results">Results</Link></Button></div>
      </div>
    );
  }
  if (!q) return null;
  const a = answers[q.id] ?? { selected_option_ids: [], text_answer: null, is_marked_for_review: false };

  const Palette = (
    <div>
      <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-5">
        {attempt.questions.map((x, i) => {
          const ans = answers[x.id];
          return (
            <button key={x.id} type="button" onClick={() => { setIdx(i); setPalette(false); }} aria-label={`Question ${i + 1}${answered(ans) ? ", answered" : ", not answered"}${ans?.is_marked_for_review ? ", marked for review" : ""}`} aria-current={i === idx ? "step" : undefined}
              className={cn("tnum relative grid h-10 place-items-center rounded-md border text-sm font-semibold transition-colors", i === idx ? "border-ink ring-2 ring-ink/20" : "border-border", answered(ans) ? "bg-role text-role-foreground" : "bg-card")}>
              {i + 1}{ans?.is_marked_for_review && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-card bg-coral" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
      <ul className="mt-4 space-y-1.5 text-xs text-muted-foreground">
        <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm bg-role" /> Answered ({counts.answered})</li>
        <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm border border-border bg-card" /> Not answered ({attempt.questions.length - counts.answered})</li>
        <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-coral" /> Marked for review ({counts.review})</li>
        <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm border-2 border-ink" /> Current question</li>
      </ul>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-3 py-2 sm:px-6">
          <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{attempt.title}</div><div className="truncate text-xs text-muted-foreground">{attempt.subject.name}</div></div>
          <SaveIndicator state={save} savedAt={savedAt} onRetry={() => void flush()} />
          <div role="timer" aria-live="off" aria-label={`Time remaining ${fmtDuration(remaining)}`} className={cn("tnum flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-mono text-base font-semibold transition-colors duration-300 sm:text-lg", warnLevel === "danger" ? "border-destructive bg-destructive text-destructive-foreground" : warnLevel === "warning" ? "border-warning bg-warning/20" : "border-border")}>
            <Clock className="h-4 w-4" aria-hidden="true" />{fmtDuration(remaining)}
          </div>
          <Button onClick={() => setConfirm(true)} className="hidden bg-role text-role-foreground hover:bg-role/90 sm:inline-flex"><Send /> Submit</Button>
        </div>
        {warnLevel !== "normal" && <p className="sr-only" aria-live="polite">{warnLevel === "danger" ? "Less than one minute remaining." : "Less than five minutes remaining."}</p>}
      </header>
      <div className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-3 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_260px]">
        <main className="min-w-0">
          <div className="mb-4 flex items-center justify-between gap-2 text-sm">
            <span className="tnum font-semibold">Question {idx + 1} <span className="font-normal text-muted-foreground">of {attempt.questions.length}</span></span>
            <span className="tnum rounded-sm bg-muted px-2 py-0.5 text-xs font-semibold">{q.marks} {q.marks === 1 ? "mark" : "marks"}</span>
          </div>
          <div key={q.id} className="page-in rounded-lg border border-border bg-card p-4 shadow-panel sm:p-6">
            <QuestionBody qid={q.id} type={q.question_type} text={q.question_text} options={q.options} value={a} disabled={closed} onChange={(v, imm) => update(q.id, v, imm)} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => update(q.id, { is_marked_for_review: !a.is_marked_for_review }, true)} aria-pressed={a.is_marked_for_review}>{a.is_marked_for_review ? <BookmarkCheck className="text-coral-strong" /> : <Bookmark />}{a.is_marked_for_review ? "Marked for review" : "Mark for review"}</Button>
            <Button variant="ghost" onClick={() => update(q.id, { selected_option_ids: [], text_answer: null }, true)} disabled={!answered(a)}><Eraser /> Clear response</Button>
          </div>
        </main>
        <aside className="hidden lg:block"><div className="sticky top-20 rounded-lg border border-border bg-card p-4 shadow-panel"><h2 className="mb-3 text-sm font-semibold">Question palette</h2>{Palette}</div></aside>
      </div>
      <footer className="sticky bottom-0 z-20 border-t border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center gap-2 px-3 py-2 sm:px-6">
          <Button variant="outline" className="h-11" onClick={() => setIdx((i) => Math.max(0, i - 1))} disabled={idx === 0}><ChevronLeft /> <span className="hidden sm:inline">Previous</span></Button>
          <Button variant="outline" className="h-11 lg:hidden" onClick={() => setPalette(true)}><Grid3x3 /> <span className="tnum">{counts.answered}/{attempt.questions.length}</span></Button>
          <div className="flex-1" />
          <Button className="h-11 bg-role text-role-foreground hover:bg-role/90 sm:hidden" onClick={() => setConfirm(true)}><Send /> Submit</Button>
          <Button variant="outline" className="h-11" onClick={() => setIdx((i) => Math.min(attempt.questions.length - 1, i + 1))} disabled={idx === attempt.questions.length - 1}><span className="hidden sm:inline">Next</span> <ChevronRight /></Button>
        </div>
      </footer>
      <Sheet open={palette} onOpenChange={setPalette}><SheetContent side="bottom" className="max-h-[80vh] overflow-y-auto" data-role="student"><SheetTitle className="mb-3">Question palette</SheetTitle>{Palette}</SheetContent></Sheet>
      <ConfirmDialog open={confirm} onOpenChange={(o) => !submit.isPending && setConfirm(o)} title="Submit examination?" confirmLabel="Submit examination" pending={submit.isPending} onConfirm={() => submit.mutate()}
        description={<>
          <p>Once submitted, you can't change your answers.</p>
          <dl className="tnum mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-md bg-muted p-2"><dt className="text-[11px] uppercase">Answered</dt><dd className="text-lg font-semibold text-foreground">{counts.answered}</dd></div>
            <div className="rounded-md bg-muted p-2"><dt className="text-[11px] uppercase">Unanswered</dt><dd className="text-lg font-semibold text-foreground">{attempt.questions.length - counts.answered}</dd></div>
            <div className="rounded-md bg-muted p-2"><dt className="text-[11px] uppercase">For review</dt><dd className="text-lg font-semibold text-foreground">{counts.review}</dd></div>
          </dl>
          {submit.isError && <p className="mt-3 text-destructive">{errorMessage(submit.error)} Your answers are kept; you can try again.</p>}
        </>} />
    </div>
  );
}

function SaveIndicator({ state, savedAt, onRetry }: { state: SaveState; savedAt: string | null; onRetry: () => void }) {
  return (
    <div aria-live="polite" className="flex items-center gap-1.5 text-xs">
      {state === "saving" && <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…</>}
      {state === "saved" && <span className="flex items-center gap-1 text-success transition-opacity"><CheckCircle2 className="h-3.5 w-3.5" /> Saved{savedAt ? ` ${new Date(savedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "Asia/Kolkata" })}` : ""}</span>}
      {state === "failed" && <span className="flex items-center gap-1 text-destructive"><CloudOff className="h-3.5 w-3.5" /> Save failed <button type="button" onClick={onRetry} className="font-semibold underline">Retry</button></span>}
      {state === "idle" && <span className="text-muted-foreground"><AlertTriangle className="mr-1 inline h-3.5 w-3.5 opacity-0" />Autosave on</span>}
    </div>
  );
}
