/**
 * URL /announcements/:id — single public announcement.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, FileText } from "lucide-react";
import { PublicLayout } from "@/components/app/PublicLayout";
import { StatusChip } from "@/components/app/data";
import { ErrorState, PageSkeleton, StatePanel } from "@/components/app/feedback";
import { Button } from "@/components/ui/button";
import { publicService } from "@/services/publicService";
import { isApiError } from "@/lib/api/errors";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/announcements/$id")({
  head: () => seo("Announcement", "Official notice from the university examination office."),
  component: Page,
});

function Page() {
  const { id } = Route.useParams();
  const q = useQuery({ queryKey: ["public", "announcement", id], queryFn: () => publicService.announcement(id) });
  if (q.isError && isApiError(q.error) && q.error.status === 404) return <PublicLayout><StatePanel code="404" title="Announcement not found" description="This notice doesn't exist or is no longer published." actions={<Button asChild><Link to="/announcements">All announcements</Link></Button>} /></PublicLayout>;
  return (
    <PublicLayout>
      <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <Link to="/announcements" className="inline-flex min-h-10 items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Back to announcements</Link>
        {q.isPending ? <PageSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : (
          <>
            <div className="mt-4 flex flex-wrap items-center gap-2"><StatusChip status={q.data.category} label={q.data.category.toLowerCase()} /><StatusChip status={q.data.priority} /><span className="tnum text-sm text-muted-foreground">Published {fmtDateTime(q.data.published_at)}</span></div>
            <h1 className="mt-3 font-display text-3xl font-semibold leading-tight sm:text-4xl">{q.data.title}</h1>
            <div className="mt-6 space-y-4 text-[15px] leading-relaxed">{q.data.body.split("\n\n").map((p, i) => <p key={i}>{p}</p>)}</div>
            {q.data.attachments.length > 0 && (
              <div className="mt-8"><h2 className="text-sm font-semibold">Attachments</h2><ul className="mt-2 space-y-2">{q.data.attachments.map((a) => <li key={a.name} className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm"><FileText className="h-4 w-4 text-cobalt" /><span className="min-w-0 flex-1 truncate">{a.name}</span><span className="tnum text-xs text-muted-foreground">{a.size_kb} KB</span></li>)}</ul><p className="mt-1 text-xs text-muted-foreground">File downloads are served by the university backend once connected.</p></div>
            )}
            <p className="mt-8 text-sm text-muted-foreground">Issued by {q.data.author.full_name}</p>
            {q.data.related.length > 0 && (
              <aside className="mt-12 border-t border-ink pt-4"><h2 className="font-display text-lg font-semibold">Related announcements</h2><ul className="mt-2 divide-y divide-border">{q.data.related.map((r) => <li key={r.id}><Link to="/announcements/$id" params={{ id: r.id }} className="flex flex-col py-3 hover:underline sm:flex-row sm:gap-4"><span className="tnum w-28 shrink-0 text-sm text-muted-foreground">{fmtDate(r.published_at)}</span><span className="font-medium">{r.title}</span></Link></li>)}</ul></aside>
            )}
          </>
        )}
      </article>
    </PublicLayout>
  );
}
