/**
 * Student portal layout (/student/*): client-only, checks GET /auth/me/ role = STUDENT, renders PortalShell + <Outlet />.
 */
import { createFileRoute } from "@tanstack/react-router";
import { PortalLayout } from "@/components/app/PortalShell";
import { seo } from "@/lib/seo";

// Session lives in the browser (HttpOnly cookies in live mode), so portal pages render client-side.
export const Route = createFileRoute("/student")({
  ssr: false,
  head: () => seo("Student Portal", "Signed-in student area of the university examination portal.", { noindex: true }),
  component: () => <PortalLayout role="STUDENT" />,
});
