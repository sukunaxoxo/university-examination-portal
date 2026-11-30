/**
 * URL /access-denied — shown when a signed-in user opens another role's portal.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicLayout } from "@/components/app/PublicLayout";
import { StatePanel } from "@/components/app/feedback";
import { Button } from "@/components/ui/button";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/access-denied")({
  head: () => seo("Access denied", "You are signed in, but your account does not have permission to open that page. Access is decided by your university role.", { noindex: true }),
  component: Page,
});

function Page() {
  return (
    <PublicLayout>
      <StatePanel code="403" tone="danger" title="Access denied" description="You are signed in, but your account does not have permission to open that page. Access is decided by your university role." actions={<><Button asChild><Link to="/portals">Choose your portal</Link></Button><Button asChild variant="outline"><Link to="/">Portal home</Link></Button></>} />
    </PublicLayout>
  );
}
