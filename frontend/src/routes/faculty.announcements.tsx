/**
 * URL /faculty/announcements — create and manage class announcements.
 */
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, FilterSelect, PageHeader, Pagination, SearchInput, StatusChip, Toolbar } from "@/components/app/data";
import { EmptyState, ErrorState, NoResults, TableSkeleton } from "@/components/app/feedback";
import { AnnouncementEditor } from "@/components/app/AnnouncementEditor";
import { facultyService } from "@/services/facultyService";
import { useSession } from "@/hooks/useSession";
import type { Announcement, AnnouncementInput } from "@/types/api";
import { errorMessage } from "@/lib/api/errors";
import { fmtDate } from "@/lib/format";

export const Route = createFileRoute("/faculty/announcements")({ component: Page });

function Page() {
  const qc = useQueryClient();
  const me = useSession().data;
  const [search, setSearch] = useState(""); const [status, setStatus] = useState("ALL"); const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Announcement | null | "new">(null);
  const classes = useQuery({ queryKey: ["faculty", "classes"], queryFn: () => facultyService.classes() });
  const q = useQuery({ queryKey: ["faculty", "announcements", search, status, page], queryFn: () => facultyService.announcements({ search, status, page }), placeholderData: keepPreviousData });
  const save = useMutation({ mutationFn: (x: AnnouncementInput & { id?: string; status: Announcement["status"] }) => facultyService.saveAnnouncement(x), onSuccess: (a) => { toast.success(a.status === "PUBLISHED" ? "Announcement published" : a.status === "ARCHIVED" ? "Announcement archived" : "Draft saved"); setEditing(null); void qc.invalidateQueries({ queryKey: ["faculty", "announcements"] }); }, onError: (e) => toast.error(errorMessage(e)) });
  const toInput = (a: Announcement): AnnouncementInput => ({ title: a.title, summary: a.summary, body: a.body, category: a.category, priority: a.priority, audience: a.audience, audience_class_ids: a.audience_class_ids, visible_from: a.visible_from, visible_until: a.visible_until });
  return (
    <>
      <PageHeader title="Announcements" subtitle="Notices for your assigned classes, plus institution notices addressed to faculty." crumbs={[{ label: "Overview", to: "/faculty/dashboard" }, { label: "Announcements" }]} actions={<Button className="bg-role text-role-foreground" onClick={() => setEditing("new")}><Plus /> New announcement</Button>} />
      <Toolbar><SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search announcements" /><FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: "DRAFT", label: "Draft" }, { value: "PUBLISHED", label: "Published" }, { value: "ARCHIVED", label: "Archived" }]} /></Toolbar>
      {q.isPending ? <TableSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.results.length === 0 ? (search || status !== "ALL" ? <NoResults onReset={() => { setSearch(""); setStatus("ALL"); }} /> : <EmptyState title="No announcements" description="Create a notice for one of your classes." />) : (
        <>
          <DataTable caption="Announcements" rows={q.data.results} rowKey={(r) => r.id} mobileTitle={(r) => r.title} columns={[
            { key: "t", header: "Title", mobile: false, cell: (r) => <span className="font-medium">{r.title}</span> },
            { key: "a", header: "Audience", cell: (r) => (r.audience === "CLASSES" ? (classes.data ?? []).filter((c) => r.audience_class_ids.includes(c.id)).map((c) => c.name).join(", ") || "Selected classes" : r.audience.charAt(0) + r.audience.slice(1).toLowerCase()) },
            { key: "p", header: "Priority", cell: (r) => <StatusChip status={r.priority} /> },
            { key: "s", header: "Status", cell: (r) => <StatusChip status={r.status} /> },
            { key: "d", header: "Updated", cell: (r) => <span className="tnum">{fmtDate(r.updated_at)}</span> },
            { key: "by", header: "Author", cell: (r) => (r.author.id === me?.id ? "You" : r.author.full_name) },
            { key: "x", header: "Actions", cell: (r) => r.author.id === me?.id ? <div className="flex gap-1"><Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Edit" onClick={() => setEditing(r)}><Pencil /></Button>{r.status !== "ARCHIVED" && <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Archive" onClick={() => save.mutate({ ...toInput(r), id: r.id, status: "ARCHIVED" })}><Archive /></Button>}</div> : <span className="text-xs text-muted-foreground">Read only</span> },
          ]} />
          <Pagination page={page} count={q.data.count} onPage={setPage} />
        </>
      )}
      <AnnouncementEditor open={!!editing} onOpenChange={(o) => !o && setEditing(null)} initial={editing && editing !== "new" ? editing : null} classes={classes.data ?? []} audiences={["CLASSES"]} pending={save.isPending}
        onSave={(input, publish) => save.mutate({ ...input, ...(editing && editing !== "new" ? { id: editing.id } : {}), status: publish ? "PUBLISHED" : "DRAFT" })} />
    </>
  );
}
