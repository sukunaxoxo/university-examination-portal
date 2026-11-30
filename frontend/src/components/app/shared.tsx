/**
 * Shared portal pieces: notifications page, change-password card and profile summary (used by every role).
 */
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Bell, CalendarClock, CheckCheck, FileCheck2, Megaphone, UserCog, Inbox, ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { notificationService } from "@/services/notificationService";
import { authService } from "@/services/authService";
import { notificationsKey } from "./NotificationBell";
import { PageHeader, Panel, SegmentedTabs } from "./data";
import { EmptyState, ErrorState, Spinner, TableSkeleton } from "./feedback";
import { ROLE_META } from "@/config/roles";
import type { Notification, Role } from "@/types/api";
import { fmtTime, initials, relativeDay } from "@/lib/format";
import { isApiError, errorMessage } from "@/lib/api/errors";
import { cn } from "@/lib/utils";

const ICONS: Record<Notification["type"], typeof Bell> = { EXAM_SCHEDULED: CalendarClock, EXAM_CHANGED: CalendarClock, RESULT_PUBLISHED: FileCheck2, ANNOUNCEMENT: Megaphone, ACCOUNT_NOTICE: UserCog, SUBMISSION: Inbox, RESULT_WORKFLOW: ClipboardCheck };

export function NotificationsPage({ role, subtitle }: { role: Role; subtitle: string }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<"ALL" | "UNREAD">("ALL");
  const q = useQuery({ queryKey: notificationsKey(role), queryFn: () => notificationService.list(role) });
  const inv = () => qc.invalidateQueries({ queryKey: notificationsKey(role) });
  const one = useMutation({ mutationFn: (id: string) => notificationService.markRead(role, id), onSuccess: inv, onError: (e) => toast.error(errorMessage(e)) });
  const all = useMutation({ mutationFn: () => notificationService.markAllRead(role), onSuccess: () => { void inv(); toast.success("All notifications marked as read"); }, onError: (e) => toast.error(errorMessage(e)) });
  const rows = (q.data?.results ?? []).filter((n) => tab === "ALL" || !n.is_read);
  const unread = q.data?.results.filter((n) => !n.is_read).length ?? 0;
  const groups = rows.reduce<Record<string, Notification[]>>((acc, n) => { const k = relativeDay(n.created_at); (acc[k] ??= []).push(n); return acc; }, {});
  return (
    <>
      <PageHeader title="Notifications" subtitle={subtitle} crumbs={[{ label: "Overview", to: ROLE_META[role].home }, { label: "Notifications" }]} actions={<Button variant="outline" onClick={() => all.mutate()} disabled={unread === 0 || all.isPending}>{all.isPending ? <Spinner /> : <CheckCheck />} Mark all as read</Button>} />
      <SegmentedTabs label="Filter notifications" value={tab} onChange={setTab} options={[{ value: "ALL", label: "All", count: q.data?.count ?? 0 }, { value: "UNREAD", label: "Unread", count: unread }]} />
      {q.isPending ? <TableSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} /> : rows.length === 0 ? <EmptyState icon={<Bell className="h-5 w-5" />} title={tab === "UNREAD" ? "No unread notifications" : "No notifications yet"} description="Schedule changes, results and announcements relevant to you will appear here." /> : (
        <div className="space-y-6">
          {Object.entries(groups).map(([day, items]) => (
            <section key={day} aria-label={day}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{day}</h2>
              <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card shadow-panel">
                {items.map((n) => { const Icon = ICONS[n.type]; return (
                  <li key={n.id} className={cn("grid grid-cols-[auto_minmax(0,1fr)] gap-3 p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center", !n.is_read && "bg-role-soft/40")}>
                    <div className={cn("grid h-9 w-9 place-items-center rounded-md", n.is_read ? "bg-muted text-muted-foreground" : "bg-role text-role-foreground")}><Icon className="h-4 w-4" /></div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-medium">{n.title}{!n.is_read && <span className="text-[10px] font-bold uppercase tracking-wider text-role">New</span>}</div>
                      <p className="text-sm text-muted-foreground">{n.body}</p>
                      <span className="tnum text-xs text-muted-foreground">{fmtTime(n.created_at)}</span>
                    </div>
                    <div className="col-span-2 flex gap-2 sm:col-span-1">
                      {n.link && <Button asChild size="sm" variant="outline"><Link to={n.link} onClick={() => !n.is_read && one.mutate(n.id)}>Open</Link></Button>}
                      {!n.is_read && <Button size="sm" variant="ghost" onClick={() => one.mutate(n.id)}>Mark read</Button>}
                    </div>
                  </li>
                ); })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

const pwSchema = z.object({ current_password: z.string().min(1, "Enter your current password."), new_password: z.string().min(10, "Use at least 10 characters.").regex(/[^A-Za-z0-9]/, "Include at least one symbol."), confirm: z.string() }).refine((v) => v.new_password === v.confirm, { path: ["confirm"], message: "Passwords do not match." });
export function ChangePasswordCard() {
  const { register, handleSubmit, reset, setError, formState: { errors } } = useForm<z.infer<typeof pwSchema>>({ resolver: zodResolver(pwSchema), defaultValues: { current_password: "", new_password: "", confirm: "" } });
  const m = useMutation({ mutationFn: (v: z.infer<typeof pwSchema>) => authService.changePassword({ current_password: v.current_password, new_password: v.new_password }), onSuccess: () => { toast.success("Password changed"); reset(); }, onError: (e) => { if (isApiError(e) && e.details["current_password"]) setError("current_password", { message: e.details["current_password"][0] ?? "" }); else toast.error(errorMessage(e)); } });
  return (
    <Panel title="Change password">
      <form noValidate onSubmit={handleSubmit((v) => m.mutate(v))} className="grid gap-3 sm:grid-cols-3">
        {(["current_password", "new_password", "confirm"] as const).map((f) => (
          <div key={f} className="space-y-1.5"><Label htmlFor={f}>{f === "current_password" ? "Current password" : f === "new_password" ? "New password" : "Confirm new password"}</Label><Input id={f} type="password" autoComplete={f === "current_password" ? "current-password" : "new-password"} className="h-10" {...register(f)} />{errors[f] && <p className="rise-in text-xs text-destructive">{errors[f]?.message}</p>}</div>
        ))}
        <div className="sm:col-span-3"><Button type="submit" disabled={m.isPending}>{m.isPending && <Spinner />}Update password</Button></div>
      </form>
    </Panel>
  );
}

export function ProfileSummary({ name, email, role, status, lines }: { name: string; email: string; role: Role; status: string; lines: [string, string][] }) {
  return (
    <section className="rise-in relative overflow-hidden rounded-lg border border-border bg-card p-5 shadow-panel">
      <span className="absolute inset-y-0 left-0 w-1.5 bg-role" aria-hidden="true" />
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-role font-display text-2xl font-semibold text-role-foreground">{initials(name)}</div>
        <div className="min-w-0 flex-1"><h2 className="truncate font-display text-2xl font-semibold">{name}</h2><p className="truncate text-sm text-muted-foreground">{email}</p></div>
        <div className="flex gap-2 text-xs"><span className="rounded-sm border border-border px-2 py-1 font-semibold uppercase tracking-wider">{ROLE_META[role].label}</span><span className="rounded-sm border border-success/30 bg-success/10 px-2 py-1 font-semibold uppercase tracking-wider text-success">{status}</span></div>
      </div>
      <dl className="mt-5 grid gap-x-6 gap-y-3 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-4">{lines.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-xs uppercase tracking-wider text-muted-foreground">{k}</dt><dd className="tnum mt-0.5 break-words text-sm font-medium">{v}</dd></div>)}</dl>
      <p className="mt-4 text-xs text-muted-foreground">Role, identifiers and enrolment details are managed by the examination office and can't be changed here.</p>
    </section>
  );
}
