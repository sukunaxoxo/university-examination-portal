/**
 * URL /admin/users/students — students only (UserList).
 */
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/data";
import { UserList } from "@/components/admin/UserList";

export const Route = createFileRoute("/admin/users/students")({ component: () => (
  <>
    <PageHeader title="Students" subtitle="Enrolled students, their classes and account status." crumbs={[{ label: "Overview", to: "/admin/dashboard" }, { label: "Students" }]} />
    <UserList kind="STUDENT" />
  </>
) });
