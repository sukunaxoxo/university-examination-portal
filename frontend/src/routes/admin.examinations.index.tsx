/**
 * URL /admin/examinations — oversight of every exam.
 */
import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { DataTable, FilterSelect, PageHeader, Pagination, SearchInput, StatusChip, Toolbar } from "@/components/app/data";
import { ErrorState, NoResults, TableSkeleton } from "@/components/app/feedback";
import { adminService } from "@/services/adminService";
import { fmtDate, fmtTime, titleCase } from "@/lib/format";

export const Route = createFileRoute("/admin/examinations/")({ component: Page });

function Page() {
  const navigate = useNavigate();
  const [f, setF] = useState({ search: "", status: "ALL", department: "ALL", subject: "ALL", class: "ALL", faculty: "ALL" }); const [page, setPage] = useState(1);
  const set = (k: keyof typeof f) => (v: string) => { setF((x) => ({ ...x, [k]: v })); setPage(1); };
  const look = useQuery({ queryKey: ["admin", "lookups"], queryFn: () => adminService.lookups() });
  const q = useQuery({ queryKey: ["admin", "examinations", f, page], queryFn: () => adminService.examinations({ ...f, page }), placeholderData: keepPreviousData });
  return (
    <>
      <PageHeader title="Examinations oversight" subtitle="Institution-wide view. Administrators observe; exam content and student answers stay with faculty." crumbs={[{ label: "Overview", to: "/admin/dashboard" }, { label: "Examinations" }]} />
      <Toolbar>
        <SearchInput value={f.search} onChange={set("search")} placeholder="Exam, subject or faculty" />
        <FilterSelect label="Status" value={f.status} onChange={set("status")} options={["DRAFT", "SCHEDULED", "LIVE", "COMPLETED", "EVALUATED", "PUBLISHED", "CANCELLED"].map((s) => ({ value: s, label: titleCase(s) }))} />
        <FilterSelect label="Department" value={f.department} onChange={set("department")} options={(look.data?.departments ?? []).map((d) => ({ value: d.id, label: d.code }))} />
        <FilterSelect label="Subject" value={f.subject} onChange={set("subject")} options={(look.data?.subjects ?? []).map((s) => ({ value: s.id, label: s.code }))} />
        <FilterSelect label="Class" value={f.class} onChange={set("class")} options={(look.data?.classes ?? []).map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect label="Faculty" value={f.faculty} onChange={set("faculty")} options={(look.data?.faculty ?? []).map((u) => ({ value: u.id, label: u.full_name }))} />
      </Toolbar>
      {q.isPending ? <TableSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : q.data.results.length === 0 ? <NoResults onReset={() => setF({ search: "", status: "ALL", department: "ALL", subject: "ALL", class: "ALL", faculty: "ALL" })} /> : (
        <>
          <DataTable caption="Examinations" rows={q.data.results} rowKey={(r) => r.id} fetching={q.isFetching} mobileTitle={(r) => r.title} onRowClick={(r) => void navigate({ to: "/admin/examinations/$id", params: { id: r.id } })} columns={[
            { key: "t", header: "Examination", mobile: false, cell: (r) => <span className="font-medium">{r.title}</span> },
            { key: "o", header: "Owner", cell: (r) => r.creator.full_name },
            { key: "d", header: "Dept", cell: (r) => r.department.code },
            { key: "c", header: "Classes", cell: (r) => r.classes.map((c) => c.name).join(", ") },
            { key: "s", header: "Schedule", cell: (r) => <span className="tnum whitespace-nowrap">{fmtDate(r.start_at)} · {fmtTime(r.start_at)}</span> },
            { key: "p", header: "Participation", cell: (r) => <span className="tnum">{r.submitted_count}/{r.assigned_count}</span> },
            { key: "st", header: "Status", cell: (r) => <StatusChip status={r.status} /> },
            { key: "a", header: "", cell: (r) => <Button asChild size="sm" variant="outline"><Link to="/admin/examinations/$id" params={{ id: r.id }} onClick={(e) => e.stopPropagation()}>Inspect</Link></Button> },
          ]} />
          <Pagination page={page} count={q.data.count} onPage={setPage} />
        </>
      )}
    </>
  );
}
