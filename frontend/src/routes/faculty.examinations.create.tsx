/**
 * URL /faculty/examinations/create — new exam (ExamBuilder).
 */
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/data";
import { ExamBuilder } from "@/components/faculty/ExamBuilder";

export const Route = createFileRoute("/faculty/examinations/create")({ component: () => (
  <>
    <PageHeader title="Create examination" subtitle="Work through each section. You can save a draft at any point." crumbs={[{ label: "Examinations", to: "/faculty/examinations" }, { label: "Create" }]} />
    <ExamBuilder />
  </>
) });
