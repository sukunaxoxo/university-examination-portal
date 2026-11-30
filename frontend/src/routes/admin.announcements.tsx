/**
 * URL /admin/announcements — institution-wide announcements.
 */
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, Pencil, Plus, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, DataTable, FilterSelect, PageHeader, Pagination, SearchInput, StatusChip, Toolbar } from "@/components/app/data";
import { ErrorState, NoResults, TableSkeleton } from "@/components/app/feedback";
import { AnnouncementEditor } from "@/components/app/AnnouncementEditor";
import { adminService } from "@/services/adminService";
import type { Announcement, AnnouncementInput } from "@/types/api";
import { errorMessage } from "@/lib/api/errors";
import { fmtDate } from "@/lib/format";

export const Route = createFileRoute("/admin/announcements")({ component: Page });

function Page() {
  const qc = useQueryClient();
  const [search, setSearch] = useState(""); const [status, setStatus] = useState("ALL"); const [priority, setPriority] = useState("ALL"); const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Announcement | "new" | null>(null);
  const [confirm, setConfirm] = useState<{ a: Announcement; action: "publish" | "archive" } | null>(null);
  const look = useQuery({ queryKey: ["admin", "lookups"], queryFn: () => adminService.lookups() });
  const q = useQuery({ queryKey: ["admin", "announcements", search, status, priority, page], queryFn: () => adminService.announcements({ search, status, priority, page }), placeholderData: keepPreviousData });
  const inv = () => qc.invalidateQueries({ queryKey: ["admin", "announcements"] });
  const save = useMutation({ mutationFn: async ({ input, publish }: { input: AnnouncementInput; publish: boolean }) => { const a = await adminService.saveAnnouncement({ ...input, ...(editing && editing !== "new" ? { id: editing.id } : {}) }); return publish ? adminService.publishAnnouncement(a.id) : a; }, onSuccess: (a) => { toast.success(a.status === "PUBLISHED" ? "Announcement published" : "Draft saved"); setEditing(null); void inv(); }, onError: (e) => toast.error(errorMessage(e)) });
  const act = useMutation({ mutationFn: ({ a, action }: { a: Announcement; action: "publish" | "archive" }) => (action === "publish" ? adminService.publishAnnouncement(a.id) : adminService.archiveAnnouncement(a.id)), onSuccess: (a) => { toast.success(`Announcement ${a.status.toLowerCase()}`); setConfirm(null); void inv(); }, onError: (e) => { toast.error(errorMessage(e)); setConfirm(null); } });
  return (
    <>
      <PageHeader title="Announcements" subtitle="Institution notices with audience, priority and visibility window. Changes are audited." crumbs={[{ label: "Overview", to: "/admin/dashboard" }, { label: "Announcements" }]} actions={<Button className="bg-ink text-lime hover:bg-ink/90" onClick={() => setEditing("new")}><Plus /> New announcement</Button>} />
      <Toolbar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search title" />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[{ value: "DRAFT", label: "Draft" }, { value: "PUBLISHED", label: "Published" }, { value: "ARCHIVED", label: "Archived" }]} />
        <FilterSelect label="Priority" value={priority} onChange={setPriority} options={[{ value: "NORMAL", label: "Normal" }, { value: "IMPORTANT", label: "Important" }, { value: "URGENT", label: "Urgent" }]} />
      </Toolbar>
      {q.isPending ? <TableSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.results.length === 0 ? <NoResults onReset={() => { setSearch(""); setStatus("ALL"); setPriority("ALL"); }} /> : (
        <>
          <DataTable caption="Announcements" rows={q.data.results} rowKey={(r) => r.id} mobileTitle={(r) => r.title} columns={[
            { key: "t", header: "Title", mobile: false, cell: (r) => <span className="font-medium">{r.title}{r.attachments.length > 0 && <span className="block text-xs font-normal text-muted-foreground">{r.attachments.length} attachment(s)</span>}</span> },
            { key: "au", header: "Audience", cell: (r) => (r.audience === "ALL" ? "All users" : r.audience === "CLASSES" ? "Selected classes" : r.audience.charAt(0) + r.audience.slice(1).toLowerCase()) },
            { key: "p", header: "Priority", cell: (r) => <StatusChip status={r.priority} /> },
            { key: "s", header: "Status", cell: (r) => <StatusChip status={r.status} /> },
            { key: "w", header: "Visible", cell: (r) => <span className="tnum whitespace-nowrap text-xs">{fmtDate(r.visible_from)}{r.visible_until ? ` – ${fmtDate(r.visible_until)}` : " onward"}</span> },
            { key: "by", header: "Author", cell: (r) => r.author.full_name },
            { key: "a", header: "Actions", cell: (r) => <div className="flex gap-1"><Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Edit" onClick={() => setEditing(r)}><Pencil /></Button>{r.status === "DRAFT" && <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Publish" onClick={() => setConfirm({ a: r, action: "publish" })}><Send /></Button>}{r.status !== "ARCHIVED" && <Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Archive" onClick={() => setConfirm({ a: r, action: "archive" })}><Archive /></Button>}</div> },
          ]} />
          <Pagination page={page} count={q.data.count} onPage={setPage} />
        </>
      )}
      <AnnouncementEditor open={!!editing} onOpenChange={(o) => !o && setEditing(null)} initial={editing && editing !== "new" ? editing : null} classes={(look.data?.classes ?? []).map((c) => ({ id: c.id, name: c.name }))} audiences={["ALL", "STUDENTS", "FACULTY", "CLASSES"]} pending={save.isPending} onSave={(input, publish) => save.mutate({ input, publish })} />
      {confirm && <ConfirmDialog open onOpenChange={(o) => !o && setConfirm(null)} destructive={confirm.action === "archive"} title={confirm.action === "publish" ? "Publish this announcement?" : "Archive this announcement?"} confirmLabel={confirm.action === "publish" ? "Publish" : "Archive"} pending={act.isPending} onConfirm={() => act.mutate(confirm)} description={confirm.action === "publish" ? "It becomes visible to the selected audience from its visibility start." : "It's removed from all listings. The record is kept for audit."} />}
    </>
  );
}
