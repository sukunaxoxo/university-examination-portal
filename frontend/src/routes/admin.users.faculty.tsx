/**
 * URL /admin/users/faculty — faculty only (UserList).
 */
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/data";
import { UserList } from "@/components/admin/UserList";

export const Route = createFileRoute("/admin/users/faculty")({ component: () => (
  <>
    <PageHeader title="Faculty" subtitle="Teaching staff, assignments and approval state." crumbs={[{ label: "Overview", to: "/admin/dashboard" }, { label: "Faculty" }]} />
    <UserList kind="FACULTY" />
  </>
) });
