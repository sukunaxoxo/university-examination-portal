/**
 * URL /faculty/notifications — notification inbox.
 */
import { createFileRoute } from "@tanstack/react-router";
import { NotificationsPage } from "@/components/app/shared";

export const Route = createFileRoute("/faculty/notifications")({ component: () => <NotificationsPage role="FACULTY" subtitle="Schedule changes, submissions, result workflow, announcements and account notices." /> });
