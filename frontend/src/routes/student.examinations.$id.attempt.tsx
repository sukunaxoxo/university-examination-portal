/**
 * URL /student/examinations/:id/attempt — full-screen exam player (countdown, autosave, submit).
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ErrorState, PageSkeleton, StatePanel } from "@/components/app/feedback";
import { ExamPlayer } from "@/components/exam/ExamPlayer";
import { studentService } from "@/services/studentService";

export const Route = createFileRoute("/student/examinations/$id/attempt")({ component: Page });

function Page() {
  const { id } = Route.useParams();
  const exam = useQuery({ queryKey: ["student", "examination", id], queryFn: () => studentService.examination(id), staleTime: 0 });
  const attemptId = exam.data?.attempt?.id;
  // Always re-read the attempt from the server on load so refresh resumes the same attempt and deadline.
  const attempt = useQuery({ queryKey: ["student", "attempt", attemptId], queryFn: () => studentService.attempt(attemptId ?? ""), enabled: Boolean(attemptId), staleTime: 0, gcTime: 0 });
  if (exam.isPending || (attemptId && attempt.isPending)) return <div className="mx-auto max-w-5xl p-6"><PageSkeleton /></div>;
  if (exam.isError) return <div className="mx-auto max-w-xl p-6"><ErrorState error={exam.error} onRetry={() => void exam.refetch()} /></div>;
  if (!attemptId) return <StatePanel code="—" title="No attempt in progress" description="Start the examination from its instructions page. Attempts are created by the server when you start." actions={<Button asChild><Link to="/student/examinations/$id/instructions" params={{ id }}>Go to instructions</Link></Button>} />;
  if (attempt.isError) return <div className="mx-auto max-w-xl p-6"><ErrorState error={attempt.error} onRetry={() => void attempt.refetch()} /></div>;
  return attempt.data ? <ExamPlayer key={attempt.data.attempt_id} initial={attempt.data} /> : null;
}
