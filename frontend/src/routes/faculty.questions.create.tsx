/**
 * URL /faculty/questions/create — new question (QuestionForm).
 */
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/data";
import { QuestionForm } from "@/components/faculty/QuestionForm";

export const Route = createFileRoute("/faculty/questions/create")({ component: () => (
  <>
    <PageHeader title="Add question" subtitle="Questions are available only for your assigned subjects." crumbs={[{ label: "Question bank", to: "/faculty/questions" }, { label: "Add question" }]} />
    <QuestionForm />
  </>
) });
