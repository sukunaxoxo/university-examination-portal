/**
 * Header notification bell with unread count and dropdown.
 */
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { notificationService } from "@/services/notificationService";
import { ROLE_META } from "@/config/roles";
import type { Role } from "@/types/api";
import { fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export const notificationsKey = (role: Role) => ["notifications", role] as const;

export function NotificationBell({ role }: { role: Role }) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: notificationsKey(role), queryFn: () => notificationService.list(role) });
  const read = useMutation({ mutationFn: (id: string) => notificationService.markRead(role, id), onSuccess: () => qc.invalidateQueries({ queryKey: notificationsKey(role) }) });
  const unread = q.data?.results.filter((n) => !n.is_read) ?? [];
  const slug = ROLE_META[role].slug;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="relative grid h-10 w-10 place-items-center rounded-md hover:bg-accent" aria-label={`Notifications, ${unread.length} unread`}>
        <Bell className="h-5 w-5" />
        {unread.length > 0 && <span className="pulse-once tnum absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-coral px-1 text-[10px] font-bold text-ink">{unread.length}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2"><span className="text-sm font-semibold">Notifications</span><span className="tnum text-xs text-muted-foreground">{unread.length} unread</span></div>
        <ul className="max-h-80 overflow-y-auto">
          {(q.data?.results ?? []).slice(0, 5).map((n) => (
            <li key={n.id}>
              <Link to={n.link ?? `/${slug}/notifications`} onClick={() => !n.is_read && read.mutate(n.id)} className={cn("block border-b border-border/60 px-3 py-2.5 text-sm hover:bg-accent", !n.is_read && "bg-role-soft/50")}>
                <div className="flex items-center gap-2 font-medium">{!n.is_read && <span className="h-1.5 w-1.5 rounded-full bg-role" aria-label="Unread" />}{n.title}</div>
                <div className="line-clamp-2 text-xs text-muted-foreground">{n.body}</div>
                <div className="tnum mt-0.5 text-[11px] text-muted-foreground">{fmtDateTime(n.created_at)}</div>
              </Link>
            </li>
          ))}
          {q.data && q.data.results.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">You're all caught up.</li>}
        </ul>
        <Link to={`/${slug}/notifications`} className="block px-3 py-2 text-center text-sm font-medium text-role hover:underline">View all notifications</Link>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
