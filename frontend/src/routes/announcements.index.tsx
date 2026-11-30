/**
 * URL /announcements — public announcement list with category filter.
 */
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Paperclip } from "lucide-react";
import { PublicLayout } from "@/components/app/PublicLayout";
import { FilterSelect, Pagination, SearchInput, StatusChip, Toolbar } from "@/components/app/data";
import { ErrorState, NoResults, TableSkeleton } from "@/components/app/feedback";
import { publicService } from "@/services/publicService";
import { fmtDate } from "@/lib/format";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/announcements/")({
  head: () => seo("Announcements", "Official examination notices, schedules and result announcements."),
  component: Page,
});
const CATS = ["EXAMINATION", "ACADEMIC", "RESULTS", "GENERAL", "SYSTEM"].map((c) => ({ value: c, label: c.charAt(0) + c.slice(1).toLowerCase() }));

function Page() {
  const [search, setSearch] = useState(""); const [category, setCategory] = useState("ALL"); const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ["public", "announcements", { search, category, page }], queryFn: () => publicService.announcements({ search, category, page }), placeholderData: keepPreviousData });
  const featured = useQuery({ queryKey: ["public", "announcements", "urgent"], queryFn: () => publicService.announcements({ priority: "URGENT", page_size: 1 }) });
  const f = featured.data?.results[0];
  return (
    <PublicLayout>
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <h1 className="font-display text-4xl font-semibold sm:text-5xl">Announcements</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">Official notices from the Office of the Controller of Examinations and academic departments. Class-specific notices appear inside each portal.</p>
        {f && (
          <Link to="/announcements/$id" params={{ id: f.id }} className="group mt-8 block border-l-4 border-coral bg-card p-5 shadow-panel">
            <div className="flex items-center gap-2"><StatusChip status="URGENT" /><span className="tnum text-xs text-muted-foreground">{fmtDate(f.published_at)}</span></div>
            <h2 className="mt-2 font-display text-2xl font-semibold group-hover:underline">{f.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{f.summary}</p>
          </Link>
        )}
        <div className="mt-8"><Toolbar><SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search announcements" /><FilterSelect label="Category" value={category} onChange={(v) => { setCategory(v); setPage(1); }} options={CATS} /></Toolbar></div>
        {q.isPending ? <TableSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.results.length === 0 ? <NoResults onReset={() => { setSearch(""); setCategory("ALL"); }} /> : (
          <>
            <ul className="divide-y divide-border border-y border-border">
              {q.data.results.map((a) => (
                <li key={a.id}>
                  <Link to="/announcements/$id" params={{ id: a.id }} className="group grid gap-1 py-4 sm:grid-cols-[8rem_1fr] sm:gap-6">
                    <span className="tnum text-sm text-muted-foreground">{fmtDate(a.published_at)}</span>
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-1.5"><StatusChip status={a.category} label={a.category.toLowerCase()} />{a.priority !== "NORMAL" && <StatusChip status={a.priority} />}{a.attachments.length > 0 && <Paperclip className="h-3.5 w-3.5 text-muted-foreground" aria-label="Has attachments" />}</span>
                      <span className="mt-1 block font-medium group-hover:underline">{a.title}</span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">{a.summary}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Pagination page={page} count={q.data.count} onPage={setPage} />
          </>
        )}
      </div>
    </PublicLayout>
  );
}
