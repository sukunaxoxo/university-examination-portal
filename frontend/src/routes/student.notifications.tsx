/**
 * URL /student/notifications — notification inbox.
 */
import { createFileRoute } from "@tanstack/react-router";
import { NotificationsPage } from "@/components/app/shared";

export const Route = createFileRoute("/student/notifications")({ component: () => <NotificationsPage role="STUDENT" subtitle="Examination schedules, changes, results and account notices." /> });
