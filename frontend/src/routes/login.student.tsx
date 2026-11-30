/**
 * URL /login/student — student sign-in (shared LoginForm, cobalt accent).
 */
import { createFileRoute } from "@tanstack/react-router";
import { LoginForm } from "@/components/auth/LoginForm";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/login/student")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => (typeof search["redirect"] === "string" ? { redirect: search["redirect"] } : {}),
  head: () => seo("Student sign-in", "Sign in to the Student Portal with your university account."),
  component: Page,
});

function Page() {
  const { redirect } = Route.useSearch();
  return <LoginForm role="STUDENT" redirect={redirect} />;
}
