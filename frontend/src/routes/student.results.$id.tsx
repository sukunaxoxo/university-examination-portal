/**
 * URL /student/results/:id — result detail and (if allowed) answer review.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Hourglass, Printer, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel, QueryView } from "@/components/app/data";
import { BarsChart } from "@/components/app/charts";
import { EmptyState } from "@/components/app/feedback";
import { studentService } from "@/services/studentService";
import { fmtDate, fmtDateTime } from "@/lib/format";

export const Route = createFileRoute("/student/results/$id")({ component: Page });

function Page() {
  const { id } = Route.useParams();
  const q = useQuery({ queryKey: ["student", "result", id], queryFn: () => studentService.result(id) });
  return (
    <QueryView query={q}>{(r) => (
      <>
        <PageHeader title={r.examination.title} subtitle={`${r.subject.name} · ${r.academic_period} · held ${fmtDate(r.exam_date)}`} crumbs={[{ label: "Results", to: "/student/results" }, { label: "Result" }]} actions={r.publication_status === "PUBLISHED" ? <Button variant="outline" onClick={() => window.print()}><Printer /> Print</Button> : undefined} />
        {r.publication_status !== "PUBLISHED" ? <EmptyState icon={<Hourglass className="h-5 w-5" />} title="Awaiting publication" description="Your submission has been received. The score will be visible here once faculty complete evaluation and publish results." /> : (
          <div className="space-y-4">
            <section className="rise-in grid overflow-hidden rounded-lg border border-border bg-card shadow-panel md:grid-cols-[280px_1fr]">
              <div className="bg-role p-6 text-role-foreground">
                <div className="text-xs font-semibold uppercase tracking-[0.14em] opacity-80">Score</div>
                <div className="tnum mt-2 font-display text-6xl font-semibold leading-none">{r.score}<span className="text-2xl opacity-70">/{r.maximum_marks}</span></div>
                <div className="tnum mt-3 text-lg">{r.percentage?.toFixed(1)}% · Grade {r.grade}</div>
              </div>
              <dl className="tnum grid grid-cols-3 gap-4 p-6 text-center">
                <div><dt className="text-xs uppercase text-muted-foreground">Correct</dt><dd className="font-display text-3xl font-semibold text-success">{r.correct_count}</dd></div>
                <div><dt className="text-xs uppercase text-muted-foreground">Incorrect</dt><dd className="font-display text-3xl font-semibold text-destructive">{r.incorrect_count}</dd></div>
                <div><dt className="text-xs uppercase text-muted-foreground">Unanswered</dt><dd className="font-display text-3xl font-semibold">{r.unanswered_count}</dd></div>
                <p className="col-span-3 text-left text-xs text-muted-foreground">Published {fmtDateTime(r.published_at)}</p>
              </dl>
            </section>
            <div className="grid gap-4 lg:grid-cols-2">
              {r.topic_performance && <Panel title="Topic performance"><BarsChart data={r.topic_performance.map((t) => ({ label: t.topic, value: t.percentage }))} horizontal /></Panel>}
              <Panel title="Faculty remarks"><p className="text-sm">{r.remarks ?? <span className="text-muted-foreground">No remarks were released for this examination.</span>}</p></Panel>
            </div>
            {r.review ? (
              <Panel title="Answer review" bodyClassName="p-0">
                <ol className="divide-y divide-border">{r.review.map((x, i) => (
                  <li key={i} className="grid gap-1 p-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                    <div><p className="flex items-start gap-2 text-sm font-medium">{x.is_correct ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />}{i + 1}. {x.question_text}</p><p className="pl-6 text-sm text-muted-foreground">Your answer: {x.your_answer}</p>{!x.is_correct && <p className="pl-6 text-sm">Correct answer: {x.correct_answer}</p>}</div>
                    <span className="tnum pl-6 text-sm font-semibold sm:pl-0">{x.awarded}/{x.marks}</span>
                  </li>))}</ol>
              </Panel>
            ) : <p className="text-sm text-muted-foreground">Answer review is not enabled for this examination.</p>}
          </div>
        )}
      </>
    )}</QueryView>
  );
}
