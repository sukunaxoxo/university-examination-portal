/**
 * Public API: announcements and institution info for signed-out pages.
 */
import { api } from "@/lib/api/client";
import { mock, fail } from "@/mocks/db";
import { appConfig, institution } from "@/config/appConfig";
import { paginate, matches, eq } from "@/lib/listing";
import type { Announcement, ListParams, Paginated } from "@/types/api";

const visible = (a: Announcement) => a.status === "PUBLISHED" && (!a.visible_until || new Date(a.visible_until) > new Date());
const byDate = (a: Announcement, b: Announcement) => (b.published_at ?? "").localeCompare(a.published_at ?? "");

const mockPublic = {
  institution: () => mock(() => ({ ...institution })),
  announcements: (params: ListParams = {}): Promise<Paginated<Announcement>> => mock((db) =>
    paginate(db.announcements.filter((a) => visible(a) && a.audience !== "CLASSES" && eq(params["category"], a.category) && eq(params["priority"], a.priority) && matches(params.search, a.title, a.summary)).sort(byDate), params)),
  announcement: (id: string) => mock((db) => {
    const a = db.announcements.find((x) => x.id === id && visible(x));
    if (!a) fail(404, "NOT_FOUND", "This announcement does not exist or is no longer available.");
    const related = db.announcements.filter((x) => x.id !== id && visible(x) && x.category === a.category).sort(byDate).slice(0, 3);
    return { ...a, related };
  }),
};

const livePublic: typeof mockPublic = {
  institution: () => api.get("/public/institution/"),
  announcements: (params = {}) => api.get("/public/announcements/", params),
  announcement: (id) => api.get(`/public/announcements/${id}/`),
};

export const publicService = appConfig.useMockData ? mockPublic : livePublic;
