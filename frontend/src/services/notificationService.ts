/**
 * Notifications API: list, unread count, mark read.
 */
import { api } from "@/lib/api/client";
import { mock } from "@/mocks/db";
import { appConfig } from "@/config/appConfig";
import type { Notification, Paginated, Role } from "@/types/api";
import { sessionUser } from "./_mockHelpers";

const base = (role: Role) => `/${role.toLowerCase()}/notifications/`;

const mockNotifications = {
  list: (role: Role): Promise<Paginated<Notification>> => mock((db) => { const u = sessionUser(db, role); const rows = db.notifications.filter((n) => n.user_id === u.id).sort((a, b) => b.created_at.localeCompare(a.created_at)).map(({ user_id: _u, ...n }) => n); return { count: rows.length, next: null, previous: null, results: rows }; }),
  markRead: (role: Role, id: string) => mock((db) => { const u = sessionUser(db, role); const n = db.notifications.find((x) => x.id === id && x.user_id === u.id); if (n) n.is_read = true; return { detail: "ok" }; }, { mutate: true }),
  markAllRead: (role: Role) => mock((db) => { const u = sessionUser(db, role); for (const n of db.notifications) if (n.user_id === u.id) n.is_read = true; return { detail: "ok" }; }, { mutate: true }),
};
const liveNotifications: typeof mockNotifications = {
  list: (role) => api.get(base(role)),
  markRead: (role, id) => api.post(`${base(role)}${id}/read/`),
  markAllRead: (role) => api.post(`${base(role)}read-all/`),
};
export const notificationService = appConfig.useMockData ? mockNotifications : liveNotifications;
