/**
 * URL /admin/users — all users (UserList).
 */
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/data";
import { UserList } from "@/components/admin/UserList";

export const Route = createFileRoute("/admin/users/")({ component: () => (
  <>
    <PageHeader title="Users" subtitle="All accounts across the institution. Students and faculty are provisioned here; there is no public registration." crumbs={[{ label: "Overview", to: "/admin/dashboard" }, { label: "Users" }]} />
    <UserList kind="ALL" />
  </>
) });
