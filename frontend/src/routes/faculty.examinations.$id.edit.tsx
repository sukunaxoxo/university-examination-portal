/**
 * URL /faculty/examinations/:id/edit — edit exam (ExamBuilder).
 */
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { PageHeader, QueryView } from "@/components/app/data";
import { ExamBuilder } from "@/components/faculty/ExamBuilder";
import { facultyService } from "@/services/facultyService";

export const Route = createFileRoute("/faculty/examinations/$id/edit")({ component: Page });

function Page() {
  const { id } = Route.useParams();
  const q = useQuery({ queryKey: ["faculty", "examination", id], queryFn: () => facultyService.examination(id) });
  return (
    <QueryView query={q}>{(e) => (
      <>
        <PageHeader title="Edit examination" subtitle={e.title} crumbs={[{ label: "Examinations", to: "/faculty/examinations" }, { label: e.subject.code ?? "Exam", to: `/faculty/examinations/${e.id}` }, { label: "Edit" }]} />
        <ExamBuilder exam={e} />
      </>
    )}</QueryView>
  );
}
