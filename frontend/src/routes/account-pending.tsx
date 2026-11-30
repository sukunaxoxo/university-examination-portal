/**
 * URL /account-pending — account awaiting administrator activation.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicLayout } from "@/components/app/PublicLayout";
import { StatePanel } from "@/components/app/feedback";
import { Button } from "@/components/ui/button";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/account-pending")({
  head: () => seo("Account awaiting approval", "Your account has been created but is not yet approved by the examination office. You'll be able to sign in once it is activated.", { noindex: true }),
  component: Page,
});

function Page() {
  return (
    <PublicLayout>
      <StatePanel code="…" tone="warning" title="Account awaiting approval" description="Your account has been created but is not yet approved by the examination office. You'll be able to sign in once it is activated." actions={<><Button asChild variant="outline"><Link to="/portals" hash="help">Contact the helpdesk</Link></Button><Button asChild variant="ghost"><Link to="/">Portal home</Link></Button></>} />
    </PublicLayout>
  );
}
