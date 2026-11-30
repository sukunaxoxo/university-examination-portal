/**
 * URL /session-expired — shown after the session/refresh token expires.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicLayout } from "@/components/app/PublicLayout";
import { StatePanel } from "@/components/app/feedback";
import { Button } from "@/components/ui/button";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/session-expired")({
  head: () => seo("Your session has expired", "For security, sessions end after a period of inactivity. Sign in again to continue — any examination in progress resumes from its last saved state.", { noindex: true }),
  component: Page,
});

function Page() {
  return (
    <PublicLayout>
      <StatePanel code="401" tone="warning" title="Your session has expired" description="For security, sessions end after a period of inactivity. Sign in again to continue — any examination in progress resumes from its last saved state." actions={<><Button asChild><Link to="/portals">Sign in again</Link></Button></>} />
    </PublicLayout>
  );
}
