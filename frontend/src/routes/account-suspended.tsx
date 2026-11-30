/**
 * URL /account-suspended — account suspended by an administrator.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicLayout } from "@/components/app/PublicLayout";
import { StatePanel } from "@/components/app/feedback";
import { Button } from "@/components/ui/button";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/account-suspended")({
  head: () => seo("Account suspended", "This account has been suspended and cannot sign in. If you think this is a mistake, contact the examination office.", { noindex: true }),
  component: Page,
});

function Page() {
  return (
    <PublicLayout>
      <StatePanel code="×" tone="danger" title="Account suspended" description="This account has been suspended and cannot sign in. If you think this is a mistake, contact the examination office." actions={<><Button asChild variant="outline"><Link to="/portals" hash="help">Contact the helpdesk</Link></Button><Button asChild variant="ghost"><Link to="/">Portal home</Link></Button></>} />
    </PublicLayout>
  );
}
