/**
 * URL /faculty/questions/:id/edit — edit an existing question (QuestionForm).
 */
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PageHeader, QueryView } from "@/components/app/data";
import { AlertBanner } from "@/components/app/feedback";
import { QuestionForm } from "@/components/faculty/QuestionForm";
import { facultyService } from "@/services/facultyService";
import { useSession } from "@/hooks/useSession";

export const Route = createFileRoute("/faculty/questions/$id/edit")({ component: Page });

function Page() {
  const { id } = Route.useParams();
  const me = useSession().data;
  const q = useQuery({ queryKey: ["faculty", "question", id], queryFn: () => facultyService.question(id) });
  return (
    <>
      <PageHeader title="Edit question" crumbs={[{ label: "Question bank", to: "/faculty/questions" }, { label: "Edit" }]} />
      <QueryView query={q}>{(question) => question.owner.id !== me?.id ? <AlertBanner tone="danger">Only the question owner ({question.owner.full_name}) can edit this question.</AlertBanner> : <QuestionForm question={question} />}</QueryView>
    </>
  );
}
