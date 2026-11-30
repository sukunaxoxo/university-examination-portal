/**
 * Admin API: users, departments, classes, subjects, exams, results, audit logs, settings. Exports mock + live implementations.
 */
import { api } from "@/lib/api/client";
import { mock, fail, newId } from "@/mocks/db";
import { appConfig } from "@/config/appConfig";
import { paginate, matches, eq, sortBy } from "@/lib/listing";
import { DEMO_PASSWORD } from "@/mocks/data";
import type {
  AcademicClass, AdminDashboard, AdminProfile, AdminResultsSummary, Announcement, AnnouncementInput, AuditLog, Department, Examination, InstitutionSettings,
  ListParams, ManagedUser, Paginated, Role, Subject,
} from "@/types/api";
import type { MockDb } from "@/mocks/data";
import { audit, scoreAttempt, sessionUser } from "./_mockHelpers";
import { fmtDate } from "@/lib/format";

const me = (db: MockDb) => sessionUser(db, "ADMIN");
export interface UserInput { role: Exclude<Role, "ADMIN">; first_name: string; last_name: string; email: string; username: string; identifier: string; department_id: string; class_id?: string; course?: string; semester?: number; academic_year?: string; designation?: string; assignments?: { subject_id: string; class_id: string }[] }
export interface UserDetail extends ManagedUser { participation: { exam: string; status: string; at: string }[]; audit: AuditLog[] }

function refreshCounts(db: MockDb) {
  for (const c of db.classes) c.student_count = db.users.filter((u) => u.role === "STUDENT" && u.academic_class?.id === c.id).length;
  for (const d of db.departments) { d.class_count = db.classes.filter((c) => c.department.id === d.id).length; d.subject_count = db.subjects.filter((s) => s.department.id === d.id).length; d.faculty_count = db.users.filter((u) => u.role === "FACULTY" && u.department?.id === d.id).length; }
}
function listUsers(db: MockDb, params: ListParams, role?: Role) {
  const rows = db.users.filter((u) => (role ? u.role === role : true) && eq(params["role"], u.role) && eq(params["status"], u.status) && eq(params["department"], u.department?.id) && eq(params["class"], u.academic_class?.id) && eq(params["semester"], u.semester === null ? undefined : String(u.semester)) && eq(params["designation"], u.designation) && matches(params.search, u.full_name, u.email, u.identifier, u.username) && (!params["created_after"] || u.created_at >= String(params["created_after"])));
  return paginate(sortBy(rows, String(params.ordering ?? "full_name"), { full_name: (r) => r.full_name, last_login: (r) => r.last_login ?? "", created_at: (r) => r.created_at }), params);
}
function setStatus(db: MockDb, id: string, status: ManagedUser["status"]) {
  const admin = me(db);
  const u = db.users.find((x) => x.id === id);
  if (!u) fail(404, "NOT_FOUND");
  if (u.id === admin.id) fail(409, "CONFLICT", "You cannot change the status of your own account.");
  u.status = status; u.updated_at = new Date().toISOString();
  audit(db, admin, status === "ACTIVE" ? "user.activate" : "user.deactivate", "User", u.full_name);
  return u;
}
function archive<T extends { id: string; is_active: boolean; name: string }>(db: MockDb, list: T[], id: string, kind: string, inUse: (x: T) => string | null) {
  const x = list.find((r) => r.id === id);
  if (!x) fail(404, "NOT_FOUND");
  const reason = inUse(x);
  if (reason && x.is_active) fail(409, "IN_USE", reason);
  x.is_active = !x.is_active;
  audit(db, me(db), `${kind}.${x.is_active ? "restore" : "archive"}`, kind, x.name);
  return x;
}

const mockAdmin = {
  dashboard: (): Promise<AdminDashboard> => mock((db) => {
    me(db);
    const students = db.users.filter((u) => u.role === "STUDENT");
    return {
      metrics: { students: students.length, active_faculty: db.users.filter((u) => u.role === "FACULTY" && u.status === "ACTIVE").length, active_exams: db.exams.filter((e) => ["LIVE", "SCHEDULED"].includes(e.status)).length, total_exams: db.exams.length, pending_actions: db.users.filter((u) => u.status === "PENDING").length + db.exams.filter((e) => e.status === "EVALUATED").length },
      activity: db.exams.flatMap((e) => e.history.map((h) => ({ at: h.at, title: `${e.subject.code} · ${h.status.toLowerCase()}`, detail: `${e.title} — ${h.note}` }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 7),
      participation: db.exams.filter((e) => e.submitted_count > 0).sort((a, b) => a.start_at.localeCompare(b.start_at)).slice(-8).map((e) => ({ label: `${e.subject.code} ${fmtDate(e.start_at).slice(0, 6)}`, value: Math.round((e.submitted_count / Math.max(1, e.assigned_count)) * 100) })),
      department_distribution: db.departments.map((d) => ({ label: d.code, value: students.filter((s) => s.department?.id === d.id).length })),
      recent_users: [...db.users].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5), recent_audit: db.audit.slice(0, 6),
      notices: [db.users.some((u) => u.status === "PENDING") ? `${db.users.filter((u) => u.status === "PENDING").length} accounts awaiting approval.` : "", db.exams.some((e) => e.status === "EVALUATED") ? "Evaluated results are awaiting publication by faculty." : "", db.settings.maintenance_banner_enabled ? "Maintenance banner is visible to all users." : ""].filter(Boolean),
    };
  }),
  profile: (): Promise<AdminProfile> => mock((db) => { const u = me(db); return { id: u.id, user: { id: u.id, full_name: u.full_name, email: u.email }, admin_id: u.identifier, phone: (u as ManagedUser & { phone?: string }).phone ?? "+91 20 0000 0001", last_login: u.last_login ?? "", session_expires_at: new Date(Date.now() + db.settings.session_access_minutes * 60000).toISOString() }; }),
  updateProfile: (input: { phone: string }): Promise<AdminProfile> => mock((db) => { const u = me(db) as ManagedUser & { phone?: string }; u.phone = input.phone; audit(db, u, "profile.update", "AdminProfile", u.full_name); return { id: u.id, user: { id: u.id, full_name: u.full_name, email: u.email }, admin_id: u.identifier, phone: input.phone, last_login: u.last_login ?? "", session_expires_at: new Date(Date.now() + 600000).toISOString() }; }, { mutate: true }),
  users: (params: ListParams = {}): Promise<Paginated<ManagedUser>> => mock((db) => { me(db); return listUsers(db, params); }),
  students: (params: ListParams = {}): Promise<Paginated<ManagedUser>> => mock((db) => { me(db); return listUsers(db, params, "STUDENT"); }),
  faculty: (params: ListParams = {}): Promise<Paginated<ManagedUser>> => mock((db) => { me(db); return listUsers(db, params, "FACULTY"); }),
  user: (id: string): Promise<UserDetail> => mock((db) => {
    me(db);
    const u = db.users.find((x) => x.id === id);
    if (!u) fail(404, "NOT_FOUND", "This user does not exist.");
    const participation = db.attempts.filter((a) => a.student_id === u.id).map((a) => ({ exam: db.exams.find((e) => e.id === a.exam_id)?.title ?? "—", status: a.status, at: a.started_at }));
    return { ...u, participation, audit: db.audit.filter((l) => l.actor.id === u.id || l.target_label === u.full_name).slice(0, 10) };
  }),
  createUser: (input: UserInput): Promise<{ user: ManagedUser; temporary_password: string }> => mock((db) => {
    const admin = me(db);
    const d: Record<string, string[]> = {};
    if (db.users.some((u) => u.email.toLowerCase() === input.email.toLowerCase())) d["email"] = ["A user with this email already exists."];
    if (db.users.some((u) => u.username.toLowerCase() === input.username.toLowerCase())) d["username"] = ["This username is taken."];
    if (db.users.some((u) => u.identifier.toLowerCase() === input.identifier.toLowerCase())) d["identifier"] = [input.role === "STUDENT" ? "This roll number is already registered." : "This employee ID is already registered."];
    if (Object.keys(d).length) fail(400, "VALIDATION_ERROR", "Please correct the highlighted fields.", d);
    const dep = db.departments.find((x) => x.id === input.department_id)!;
    const cls = input.class_id ? db.classes.find((c) => c.id === input.class_id) : undefined;
    const now = new Date().toISOString();
    const u: ManagedUser = { id: newId(input.role === "STUDENT" ? "u" : "f"), username: input.username, email: input.email, first_name: input.first_name, last_name: input.last_name, full_name: `${input.first_name} ${input.last_name}`, role: input.role, status: "ACTIVE", identifier: input.identifier, department: { id: dep.id, name: dep.name, code: dep.code }, academic_class: cls ? { id: cls.id, name: cls.name } : null, course: input.course ?? null, semester: input.semester ?? null, academic_year: input.academic_year ?? null, designation: input.designation ?? null, assignments: (input.assignments ?? []).map((a) => { const s = db.subjects.find((x) => x.id === a.subject_id)!; const c = db.classes.find((x) => x.id === a.class_id)!; return { subject: { id: s.id, name: s.name, code: s.code }, academic_class: { id: c.id, name: c.name } }; }), last_login: null, created_at: now, updated_at: now };
    db.users.push(u);
    db.accounts.push({ user_id: u.id, email: u.email, username: u.username, password: DEMO_PASSWORD });
    refreshCounts(db);
    audit(db, admin, "user.create", "User", u.full_name, "SUCCESS", { role: u.role });
    return { user: u, temporary_password: "Issued by email invitation" };
  }, { mutate: true }),
  updateUser: (id: string, patch: { class_id?: string; academic_year?: string; assignments?: { subject_id: string; class_id: string }[]; status?: ManagedUser["status"] }): Promise<ManagedUser> => mock((db) => {
    const admin = me(db);
    const u = db.users.find((x) => x.id === id);
    if (!u) fail(404, "NOT_FOUND");
    if (patch.class_id) { const c = db.classes.find((x) => x.id === patch.class_id)!; u.academic_class = { id: c.id, name: c.name }; u.semester = c.semester; u.course = c.course; }
    if (patch.academic_year) u.academic_year = patch.academic_year;
    if (patch.assignments) { u.assignments = patch.assignments.map((a) => { const s = db.subjects.find((x) => x.id === a.subject_id)!; const c = db.classes.find((x) => x.id === a.class_id)!; if (!s.faculty_ids.includes(u.id)) s.faculty_ids.push(u.id); return { subject: { id: s.id, name: s.name, code: s.code }, academic_class: { id: c.id, name: c.name } }; }); }
    if (patch.status === "ACTIVE" && u.status === "PENDING") u.status = "ACTIVE";
    u.updated_at = new Date().toISOString();
    refreshCounts(db);
    audit(db, admin, "user.update", "User", u.full_name);
    return u;
  }, { mutate: true }),
  activate: (id: string) => mock((db) => setStatus(db, id, "ACTIVE"), { mutate: true }),
  deactivate: (id: string) => mock((db) => setStatus(db, id, "DEACTIVATED"), { mutate: true }),
  bulkAssignClass: (ids: string[], classId: string, academicYear: string): Promise<{ id: string; name: string; ok: boolean; message: string }[]> => mock((db) => {
    const admin = me(db);
    const c = db.classes.find((x) => x.id === classId);
    if (!c) fail(404, "NOT_FOUND");
    const out = ids.map((id) => { const u = db.users.find((x) => x.id === id); if (!u) return { id, name: id, ok: false, message: "Not found" }; if (u.status !== "ACTIVE") return { id, name: u.full_name, ok: false, message: `Account is ${u.status.toLowerCase()}` }; if (c.department.id !== u.department?.id) return { id, name: u.full_name, ok: false, message: "Class belongs to another department" }; u.academic_class = { id: c.id, name: c.name }; u.semester = c.semester; u.academic_year = academicYear; return { id, name: u.full_name, ok: true, message: `Assigned to ${c.name}` }; });
    refreshCounts(db);
    audit(db, admin, "assignment.students", "AcademicClass", c.name, "SUCCESS", { count: out.filter((o) => o.ok).length });
    return out;
  }, { mutate: true }),
  departments: (params: ListParams = {}): Promise<Paginated<Department>> => mock((db) => { me(db); refreshCounts(db); return paginate(db.departments.filter((d) => matches(params.search, d.name, d.code) && (params["status"] === undefined || params["status"] === "ALL" || (params["status"] === "ACTIVE") === d.is_active)), params); }),
  saveDepartment: (input: { id?: string; name: string; code: string; description: string }): Promise<Department> => mock((db) => {
    if (db.departments.some((d) => d.code.toLowerCase() === input.code.toLowerCase() && d.id !== input.id)) fail(400, "VALIDATION_ERROR", "Please correct the highlighted fields.", { code: ["This department code already exists."] });
    const now = new Date().toISOString();
    const ex = input.id ? db.departments.find((d) => d.id === input.id) : undefined;
    const d: Department = ex ? Object.assign(ex, { name: input.name, code: input.code, description: input.description, updated_at: now }) : { id: newId("d"), name: input.name, code: input.code.toUpperCase(), description: input.description, is_active: true, class_count: 0, subject_count: 0, faculty_count: 0, created_at: now, updated_at: now };
    if (!ex) db.departments.push(d);
    audit(db, me(db), ex ? "department.update" : "department.create", "Department", d.name);
    return d;
  }, { mutate: true }),
  archiveDepartment: (id: string) => mock((db) => archive(db, db.departments, id, "Department", (d) => (db.classes.some((c) => c.department.id === d.id && c.is_active) ? "This department has active classes. Archive them first." : null)), { mutate: true }),
  classes: (params: ListParams = {}): Promise<Paginated<AcademicClass>> => mock((db) => { me(db); refreshCounts(db); return paginate(db.classes.filter((c) => matches(params.search, c.name, c.course) && eq(params["department"], c.department.id) && eq(params["semester"], String(c.semester))), params); }),
  saveClass: (input: { id?: string; name: string; department_id: string; course: string; semester: number; academic_year: string; subject_ids: string[] }): Promise<AcademicClass> => mock((db) => {
    if (db.classes.some((c) => c.id !== input.id && c.name.toLowerCase() === input.name.toLowerCase() && c.academic_year === input.academic_year)) fail(400, "VALIDATION_ERROR", "Please correct the highlighted fields.", { name: ["A class with this name already exists for this academic year."] });
    const dep = db.departments.find((d) => d.id === input.department_id)!;
    const now = new Date().toISOString();
    const ex = input.id ? db.classes.find((c) => c.id === input.id) : undefined;
    const c: AcademicClass = ex ? Object.assign(ex, { name: input.name, department: { id: dep.id, name: dep.name, code: dep.code }, course: input.course, semester: input.semester, academic_year: input.academic_year, subject_ids: input.subject_ids, updated_at: now }) : { id: newId("c"), name: input.name, department: { id: dep.id, name: dep.name, code: dep.code }, course: input.course, semester: input.semester, academic_year: input.academic_year, subject_ids: input.subject_ids, student_count: 0, is_active: true, created_at: now, updated_at: now };
    if (!ex) db.classes.push(c);
    for (const s of db.subjects) { const has = input.subject_ids.includes(s.id); s.class_ids = has ? [...new Set([...s.class_ids, c.id])] : s.class_ids.filter((x) => x !== c.id); }
    refreshCounts(db);
    audit(db, me(db), ex ? "class.update" : "class.create", "AcademicClass", c.name);
    return c;
  }, { mutate: true }),
  archiveClass: (id: string) => mock((db) => archive(db, db.classes, id, "AcademicClass", (c) => (db.exams.some((e) => ["SCHEDULED", "LIVE"].includes(e.status) && e.classes.some((x) => x.id === c.id)) ? "This class has scheduled or live examinations." : null)), { mutate: true }),
  subjects: (params: ListParams = {}): Promise<Paginated<Subject>> => mock((db) => { me(db); return paginate(db.subjects.filter((s) => matches(params.search, s.name, s.code) && eq(params["department"], s.department.id)), params); }),
  saveSubject: (input: { id?: string; name: string; code: string; department_id: string; semester: number | null; credits: number | null; class_ids: string[]; faculty_ids: string[] }): Promise<Subject> => mock((db) => {
    if (db.subjects.some((s) => s.id !== input.id && s.code.toLowerCase() === input.code.toLowerCase())) fail(400, "VALIDATION_ERROR", "Please correct the highlighted fields.", { code: ["This subject code already exists."] });
    const dep = db.departments.find((d) => d.id === input.department_id)!;
    const now = new Date().toISOString();
    const ex = input.id ? db.subjects.find((s) => s.id === input.id) : undefined;
    const s: Subject = ex ? Object.assign(ex, { name: input.name, code: input.code, department: { id: dep.id, name: dep.name, code: dep.code }, semester: input.semester, credits: input.credits, class_ids: input.class_ids, faculty_ids: input.faculty_ids, updated_at: now }) : { id: newId("s"), name: input.name, code: input.code.toUpperCase(), department: { id: dep.id, name: dep.name, code: dep.code }, semester: input.semester, credits: input.credits, class_ids: input.class_ids, faculty_ids: input.faculty_ids, description: "", is_active: true, created_at: now, updated_at: now };
    if (!ex) db.subjects.push(s);
    for (const c of db.classes) c.subject_ids = input.class_ids.includes(c.id) ? [...new Set([...c.subject_ids, s.id])] : c.subject_ids.filter((x) => x !== s.id);
    refreshCounts(db);
    audit(db, me(db), ex ? "subject.update" : "subject.create", "Subject", s.name);
    return s;
  }, { mutate: true }),
  archiveSubject: (id: string) => mock((db) => archive(db, db.subjects, id, "Subject", (s) => (db.exams.some((e) => e.subject.id === s.id && e.status !== "CANCELLED") ? "This subject is referenced by examinations and records." : null)), { mutate: true }),
  examinations: (params: ListParams = {}): Promise<Paginated<Examination>> => mock((db) => { me(db); return paginate(sortBy(db.exams.filter((e) => eq(params["status"], e.status) && eq(params["department"], e.department.id) && eq(params["subject"], e.subject.id) && eq(params["faculty"], e.creator.id) && (params["class"] === undefined || params["class"] === "ALL" || e.classes.some((c) => c.id === params["class"])) && matches(params.search, e.title, e.subject.name, e.creator.full_name)), String(params.ordering ?? "-start_at"), { start_at: (r) => r.start_at, title: (r) => r.title }), params); }),
  examination: (id: string): Promise<Examination & { audit: AuditLog[] }> => mock((db) => { me(db); const e = db.exams.find((x) => x.id === id); if (!e) fail(404, "NOT_FOUND", "This examination does not exist."); return { ...e, audit: db.audit.filter((l) => l.target_label === e.title).slice(0, 8) }; }),
  cancelExamination: (id: string, reason: string): Promise<Examination> => mock((db) => {
    const admin = me(db); const e = db.exams.find((x) => x.id === id);
    if (!e) fail(404, "NOT_FOUND");
    if (!["SCHEDULED", "LIVE", "DRAFT"].includes(e.status)) fail(409, "INVALID_TRANSITION", "Only draft, scheduled or live examinations can be cancelled.");
    if (reason.trim().length < 10) fail(400, "VALIDATION_ERROR", "Please correct the highlighted fields.", { reason: ["Give a reason of at least 10 characters."] });
    e.status = "CANCELLED"; e.history.push({ at: new Date().toISOString(), status: "CANCELLED", actor: admin.full_name, note: `Administrative cancellation: ${reason}` });
    audit(db, admin, "exam.cancel", "Examination", e.title, "SUCCESS", { reason });
    return e;
  }, { mutate: true }),
  results: (params: ListParams = {}): Promise<AdminResultsSummary> => mock((db) => {
    me(db);
    const exams = db.exams.filter((e) => ["COMPLETED", "EVALUATED", "PUBLISHED"].includes(e.status) && eq(params["department"], e.department.id) && eq(params["subject"], e.subject.id) && (params["class"] === undefined || params["class"] === "ALL" || e.classes.some((c) => c.id === params["class"])));
    const rows = exams.map((e) => { const at = db.attempts.filter((a) => a.exam_id === e.id); const sc = at.map((a) => (scoreAttempt(db, a).score / Math.max(1, e.total_marks)) * 100); return { examination_id: e.id, title: e.title, subject: e.subject, department: e.department, class_names: e.classes.map((c) => c.name), publication_status: (e.status === "PUBLISHED" ? "PUBLISHED" : "PENDING") as AdminResultsSummary["rows"][number]["publication_status"], average: sc.length ? Math.round(sc.reduce((a, b) => a + b, 0) / sc.length) : 0, pass_rate: sc.length ? Math.round((sc.filter((s) => s >= e.settings.pass_percentage).length / sc.length) * 100) : 0, candidates: at.length }; }).filter((r) => eq(params["status"], r.publication_status));
    const depMap = new Map<string, number[]>(); for (const r of rows) depMap.set(r.department.code ?? r.department.name, [...(depMap.get(r.department.code ?? r.department.name) ?? []), r.average]);
    return { rows, department_averages: [...depMap].map(([label, v]) => ({ label, value: Math.round(v.reduce((a, b) => a + b, 0) / v.length) })), status_counts: ["PUBLISHED", "PENDING"].map((s) => ({ label: s === "PUBLISHED" ? "Published" : "Awaiting publication", value: rows.filter((r) => r.publication_status === s).length })) };
  }),
  announcements: (params: ListParams = {}): Promise<Paginated<Announcement>> => mock((db) => { me(db); return paginate(db.announcements.filter((a) => eq(params["status"], a.status) && eq(params["priority"], a.priority) && matches(params.search, a.title)).sort((a, b) => b.updated_at.localeCompare(a.updated_at)), params); }),
  saveAnnouncement: (input: AnnouncementInput & { id?: string }): Promise<Announcement> => mock((db) => {
    const u = me(db); const now = new Date().toISOString();
    const ex = input.id ? db.announcements.find((a) => a.id === input.id) : undefined;
    const a: Announcement = ex ? Object.assign(ex, input, { updated_at: now }) : { ...input, id: newId("n"), status: "DRAFT", published_at: null, attachments: [], author: { id: u.id, full_name: u.full_name, role: "ADMIN" }, updated_at: now };
    if (!ex) db.announcements.unshift(a);
    audit(db, u, ex ? "announcement.update" : "announcement.create", "Announcement", a.title);
    return a;
  }, { mutate: true }),
  publishAnnouncement: (id: string): Promise<Announcement> => mock((db) => { const a = db.announcements.find((x) => x.id === id); if (!a) fail(404, "NOT_FOUND"); a.status = "PUBLISHED"; a.published_at = new Date().toISOString(); a.updated_at = a.published_at; audit(db, me(db), "announcement.publish", "Announcement", a.title); return a; }, { mutate: true }),
  archiveAnnouncement: (id: string): Promise<Announcement> => mock((db) => { const a = db.announcements.find((x) => x.id === id); if (!a) fail(404, "NOT_FOUND"); a.status = "ARCHIVED"; a.updated_at = new Date().toISOString(); audit(db, me(db), "announcement.archive", "Announcement", a.title); return a; }, { mutate: true }),
  auditLogs: (params: ListParams = {}): Promise<Paginated<AuditLog>> => mock((db) => { me(db); return paginate(db.audit.filter((l) => eq(params["actor_role"], l.actor_role) && eq(params["outcome"], l.outcome) && eq(params["target_type"], l.target_type) && matches(params.search, l.actor.full_name, l.action, l.target_label, l.ip_address) && (!params["date_from"] || l.timestamp >= String(params["date_from"])) && (!params["date_to"] || l.timestamp <= `${String(params["date_to"])}T23:59:59Z`)), { ...params, page_size: 15 }); }),
  settings: (): Promise<InstitutionSettings> => mock((db) => { me(db); return db.settings; }),
  updateSettings: (patch: Partial<InstitutionSettings>): Promise<InstitutionSettings> => mock((db) => { const u = me(db); Object.assign(db.settings, patch, { updated_at: new Date().toISOString() }); audit(db, u, "settings.update", "Settings", "Institution settings", "SUCCESS", { fields: Object.keys(patch).join(", ") }); return db.settings; }, { mutate: true }),
  lookups: (): Promise<{ departments: Department[]; classes: AcademicClass[]; subjects: Subject[]; faculty: ManagedUser[] }> => mock((db) => ({ departments: db.departments, classes: db.classes, subjects: db.subjects, faculty: db.users.filter((u) => u.role === "FACULTY") })),
};

const liveAdmin: typeof mockAdmin = {
  dashboard: () => api.get("/admin/dashboard/"),
  profile: () => api.get("/admin/profile/"),
  updateProfile: (input) => api.patch("/admin/profile/", input),
  users: (params = {}) => api.get("/admin/users/", params),
  students: (params = {}) => api.get("/admin/students/", params),
  faculty: (params = {}) => api.get("/admin/faculty/", params),
  user: (id) => api.get(`/admin/users/${id}/`),
  createUser: (input) => api.post("/admin/users/", input),
  updateUser: (id, patch) => api.patch(`/admin/users/${id}/`, patch),
  activate: (id) => api.post(`/admin/users/${id}/activate/`),
  deactivate: (id) => api.post(`/admin/users/${id}/deactivate/`),
  bulkAssignClass: (ids, classId, academicYear) => api.post("/admin/assignments/students/", { student_ids: ids, academic_class_id: classId, academic_year: academicYear }),
  departments: (params = {}) => api.get("/admin/departments/", params),
  saveDepartment: (input) => (input.id ? api.patch(`/admin/departments/${input.id}/`, input) : api.post("/admin/departments/", input)),
  archiveDepartment: (id) => api.post(`/admin/departments/${id}/archive/`),
  classes: (params = {}) => api.get("/admin/classes/", params),
  saveClass: (input) => (input.id ? api.patch(`/admin/classes/${input.id}/`, input) : api.post("/admin/classes/", input)),
  archiveClass: (id) => api.post(`/admin/classes/${id}/archive/`),
  subjects: (params = {}) => api.get("/admin/subjects/", params),
  saveSubject: (input) => (input.id ? api.patch(`/admin/subjects/${input.id}/`, input) : api.post("/admin/subjects/", input)),
  archiveSubject: (id) => api.post(`/admin/subjects/${id}/archive/`),
  examinations: (params = {}) => api.get("/admin/examinations/", params),
  examination: (id) => api.get(`/admin/examinations/${id}/`),
  cancelExamination: (id, reason) => api.post(`/admin/examinations/${id}/cancel/`, { reason }),
  results: (params = {}) => api.get("/admin/results/", params),
  announcements: (params = {}) => api.get("/admin/announcements/", params),
  saveAnnouncement: (input) => (input.id ? api.patch(`/admin/announcements/${input.id}/`, input) : api.post("/admin/announcements/", input)),
  publishAnnouncement: (id) => api.post(`/admin/announcements/${id}/publish/`),
  archiveAnnouncement: (id) => api.post(`/admin/announcements/${id}/archive/`),
  auditLogs: (params = {}) => api.get("/admin/audit-logs/", params),
  settings: () => api.get("/admin/settings/"),
  updateSettings: (patch) => api.patch("/admin/settings/", patch),
  lookups: async () => {
    const [departments, classes, subjects, faculty] = await Promise.all([api.get<Paginated<Department>>("/admin/departments/", { page_size: 200 }), api.get<Paginated<AcademicClass>>("/admin/classes/", { page_size: 200 }), api.get<Paginated<Subject>>("/admin/subjects/", { page_size: 200 }), api.get<Paginated<ManagedUser>>("/admin/faculty/", { page_size: 200 })]);
    return { departments: departments.results, classes: classes.results, subjects: subjects.results, faculty: faculty.results };
  },
};

export const adminService = appConfig.useMockData ? mockAdmin : liveAdmin;
