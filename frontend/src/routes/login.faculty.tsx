/**
 * URL /login/faculty — faculty sign-in (shared LoginForm, coral accent).
 */
import { createFileRoute } from "@tanstack/react-router";
import { LoginForm } from "@/components/auth/LoginForm";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/login/faculty")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => (typeof search["redirect"] === "string" ? { redirect: search["redirect"] } : {}),
  head: () => seo("Faculty sign-in", "Sign in to the Faculty Portal with your university account."),
  component: Page,
});

function Page() {
  const { redirect } = Route.useSearch();
  return <LoginForm role="FACULTY" redirect={redirect} />;
}
