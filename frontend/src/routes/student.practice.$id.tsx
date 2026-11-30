/**
 * URL /student/practice/:id — take a practice quiz with instant feedback after submit.
 */
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, ChevronLeft, ChevronRight, XCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { MetricCard, PageHeader, Panel, QueryView, StatusChip } from "@/components/app/data";
import { AlertBanner, Spinner } from "@/components/app/feedback";
import { QuestionBody, type AnswerValue } from "@/components/exam/QuestionBody";
import { studentService } from "@/services/studentService";
import type { PracticeAttempt, PracticeFeedback, PracticeSummary } from "@/types/api";
import { errorMessage } from "@/lib/api/errors";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/student/practice/$id")({ component: Page });

function Page() {
  const { id } = Route.useParams();
  const q = useQuery({ queryKey: ["student", "practice-quiz", id], queryFn: () => studentService.practice(id) });
  const start = useMutation({ mutationFn: () => studentService.startPractice(id) });
  return (
    <QueryView query={q}>{(quiz) => (
      <>
        <PageHeader eyebrow={<span className="inline-flex items-center gap-1.5 rounded-sm bg-lime px-1.5 py-0.5 text-ink">Practice</span>} title={quiz.title} subtitle={`${quiz.subject.name} · ${quiz.topic}`} crumbs={[{ label: "Practice", to: "/student/practice" }, { label: quiz.title }]} />
        {start.data ? <PracticeRunner key={start.data.id} attempt={start.data} onRestart={() => start.mutate()} /> : (
          <Panel className="max-w-xl">
            <dl className="tnum grid grid-cols-3 gap-3 text-sm"><div><dt className="text-xs uppercase text-muted-foreground">Questions</dt><dd className="text-lg font-semibold">{quiz.question_count}</dd></div><div><dt className="text-xs uppercase text-muted-foreground">Time</dt><dd className="text-lg font-semibold">~{quiz.estimated_minutes} min</dd></div><div><dt className="text-xs uppercase text-muted-foreground">Level</dt><dd><StatusChip status={quiz.difficulty} /></dd></div></dl>
            <p className="mt-4 text-sm text-muted-foreground">{quiz.instant_feedback ? "You'll see whether each answer is correct as you go." : "Feedback and explanations are shown when you finish."} Practice is untimed and never affects official records.</p>
            {start.isError && <div className="mt-3"><AlertBanner tone="danger">{errorMessage(start.error)}</AlertBanner></div>}
            <Button className="mt-5 bg-role text-role-foreground" onClick={() => start.mutate()} disabled={start.isPending}>{start.isPending && <Spinner />}Start practice</Button>
          </Panel>
        )}
      </>
    )}</QueryView>
  );
}

function PracticeRunner({ attempt, onRestart }: { attempt: PracticeAttempt; onRestart: () => void }) {
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, AnswerValue>>({});
  const [feedback, setFeedback] = useState<Record<string, PracticeFeedback>>({});
  const [summary, setSummary] = useState<PracticeSummary | null>(null);
  const check = useMutation({ mutationFn: (qid: string) => studentService.savePracticeAnswer(attempt.id, { question_id: qid, ...(answers[qid] ?? { selected_option_ids: [], text_answer: null }), is_marked_for_review: false }), onSuccess: (r) => { if (r.feedback) setFeedback((f) => ({ ...f, [r.feedback!.question_id]: r.feedback! })); } });
  const finish = useMutation({ mutationFn: () => studentService.submitPractice(attempt.id, attempt.questions.map((q) => ({ question_id: q.id, ...(answers[q.id] ?? { selected_option_ids: [], text_answer: null }), is_marked_for_review: false }))), onSuccess: setSummary });
  const q = attempt.questions[idx];
  if (summary) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><MetricCard label="Score" value={summary.score} suffix={`/${summary.total}`} accent /><MetricCard label="Correct" value={summary.correct} /><MetricCard label="Incorrect" value={summary.incorrect} /><MetricCard label="Unanswered" value={summary.unanswered} /></div>
        <Panel title="Review" action={<Button size="sm" variant="outline" onClick={onRestart}><RotateCcw /> Try again</Button>} bodyClassName="p-0">
          <ol className="divide-y divide-border">{attempt.questions.map((qq, i) => { const f = summary.feedback[i]; return (
            <li key={qq.id} className="p-4">
              <div className="flex items-start gap-2">{f?.is_correct ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />}<p className="text-sm font-medium">{i + 1}. {qq.question_text}</p></div>
              <p className="mt-1 pl-6 text-sm text-muted-foreground">Correct answer: {qq.question_type === "SHORT_ANSWER" ? f?.correct_text : qq.options.filter((o) => f?.correct_option_ids.includes(o.id)).map((o) => o.text).join(", ")}</p>
              {f?.explanation && <p className="mt-1 pl-6 text-sm">{f.explanation}</p>}
            </li>); })}</ol>
        </Panel>
        <Button asChild variant="ghost"><Link to="/student/practice">Back to practice</Link></Button>
      </div>
    );
  }
  if (!q) return null;
  const val = answers[q.id] ?? { selected_option_ids: [], text_answer: null };
  const fb = feedback[q.id];
  const done = Object.keys(answers).length;
  return (
    <div className="max-w-3xl">
      <div className="mb-3 flex items-center gap-3 text-sm"><span className="tnum font-semibold">Question {idx + 1} of {attempt.questions.length}</span><Progress value={(done / attempt.questions.length) * 100} className="h-1.5 flex-1" aria-label="Progress" /></div>
      <div key={q.id} className="page-in rounded-lg border border-border bg-card p-5 shadow-panel">
        <QuestionBody qid={q.id} type={q.question_type} text={q.question_text} options={q.options} value={val} disabled={Boolean(fb)} feedback={fb ?? null} onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))} />
        {fb && <div className={cn("rise-in mt-4 rounded-md p-3 text-sm", fb.is_correct ? "bg-success/10" : "bg-destructive/5")}><strong>{fb.is_correct ? "Correct." : "Not quite."}</strong> {fb.explanation}</div>}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setIdx((i) => i - 1)} disabled={idx === 0}><ChevronLeft /> Previous</Button>
        {attempt.quiz.instant_feedback && !fb && <Button variant="outline" onClick={() => check.mutate(q.id)} disabled={check.isPending || (!val.selected_option_ids.length && !val.text_answer)}>{check.isPending && <Spinner />}Check answer</Button>}
        <div className="flex-1" />
        {idx < attempt.questions.length - 1 ? <Button onClick={() => setIdx((i) => i + 1)}>Next <ChevronRight /></Button> : <Button className="bg-role text-role-foreground" onClick={() => finish.mutate()} disabled={finish.isPending}>{finish.isPending && <Spinner />}Finish practice</Button>}
      </div>
    </div>
  );
}
