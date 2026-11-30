/**
 * URL /500 — generic server error page.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicLayout } from "@/components/app/PublicLayout";
import { StatePanel } from "@/components/app/feedback";
import { Button } from "@/components/ui/button";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/500")({
  head: () => seo("Something went wrong", "The server couldn't complete the request. No technical details are shown for your security. Please try again shortly.", { noindex: true }),
  component: Page,
});

function Page() {
  return (
    <PublicLayout>
      <StatePanel code="500" tone="danger" title="Something went wrong" description="The server couldn't complete the request. No technical details are shown for your security. Please try again shortly." actions={<><Button onClick={() => window.history.back()}>Go back</Button><Button asChild variant="outline"><Link to="/">Portal home</Link></Button></>} />
    </PublicLayout>
  );
}
