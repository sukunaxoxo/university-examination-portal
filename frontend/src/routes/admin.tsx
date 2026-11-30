/**
 * Admin portal layout (/admin/*): client-only, checks role = ADMIN, renders PortalShell + <Outlet />.
 */
import { createFileRoute } from "@tanstack/react-router";
import { PortalLayout } from "@/components/app/PortalShell";
import { seo } from "@/lib/seo";

// Session lives in the browser (HttpOnly cookies in live mode), so portal pages render client-side.
export const Route = createFileRoute("/admin")({
  ssr: false,
  head: () => seo("Admin Portal", "Signed-in admin area of the university examination portal.", { noindex: true }),
  component: () => <PortalLayout role="ADMIN" />,
});
