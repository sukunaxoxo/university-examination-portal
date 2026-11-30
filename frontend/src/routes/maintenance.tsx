/**
 * URL /maintenance — planned maintenance notice.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicLayout } from "@/components/app/PublicLayout";
import { StatePanel } from "@/components/app/feedback";
import { Button } from "@/components/ui/button";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/maintenance")({
  head: () => seo("Scheduled maintenance", "The examination portal is temporarily unavailable while we carry out scheduled maintenance. No examinations are scheduled during this window.", { noindex: true }),
  component: Page,
});

function Page() {
  return (
    <PublicLayout>
      <StatePanel code="⏲" tone="warning" title="Scheduled maintenance" description="The examination portal is temporarily unavailable while we carry out scheduled maintenance. No examinations are scheduled during this window." actions={<><Button onClick={() => window.location.reload()}>Check again</Button><Button asChild variant="outline"><Link to="/announcements">View announcements</Link></Button></>} />
    </PublicLayout>
  );
}
