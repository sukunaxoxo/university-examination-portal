/**
 * Faculty portal layout (/faculty/*): client-only, checks role = FACULTY, renders PortalShell + <Outlet />.
 */
import { createFileRoute } from "@tanstack/react-router";
import { PortalLayout } from "@/components/app/PortalShell";
import { seo } from "@/lib/seo";

// Session lives in the browser (HttpOnly cookies in live mode), so portal pages render client-side.
export const Route = createFileRoute("/faculty")({
  ssr: false,
  head: () => seo("Faculty Portal", "Signed-in faculty area of the university examination portal.", { noindex: true }),
  component: () => <PortalLayout role="FACULTY" />,
});
