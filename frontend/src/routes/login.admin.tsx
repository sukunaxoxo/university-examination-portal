/**
 * URL /login/admin — administrator sign-in (shared LoginForm, ink/lime accent).
 */
import { createFileRoute } from "@tanstack/react-router";
import { LoginForm } from "@/components/auth/LoginForm";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/login/admin")({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => (typeof search["redirect"] === "string" ? { redirect: search["redirect"] } : {}),
  head: () => seo("Administrator sign-in", "Sign in to the Administrator Portal with your university account."),
  component: Page,
});

function Page() {
  const { redirect } = Route.useSearch();
  return <LoginForm role="ADMIN" redirect={redirect} />;
}
