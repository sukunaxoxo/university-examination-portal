/**
 * URL /admin/notifications — notification inbox.
 */
import { createFileRoute } from "@tanstack/react-router";
import { NotificationsPage } from "@/components/app/shared";

export const Route = createFileRoute("/admin/notifications")({ component: () => <NotificationsPage role="ADMIN" subtitle="Approvals, system notices and account events." /> });
