/**
 * URL /404 — explicit not-found page.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicLayout } from "@/components/app/PublicLayout";
import { StatePanel } from "@/components/app/feedback";
import { Button } from "@/components/ui/button";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/404")({
  head: () => seo("Page not found", "The page you're looking for doesn't exist or has been moved.", { noindex: true }),
  component: Page,
});

function Page() {
  return (
    <PublicLayout>
      <StatePanel code="404" tone="neutral" title="Page not found" description="The page you're looking for doesn't exist or has been moved." actions={<><Button asChild><Link to="/">Portal home</Link></Button><Button asChild variant="outline"><Link to="/announcements">Announcements</Link></Button></>} />
    </PublicLayout>
  );
}
