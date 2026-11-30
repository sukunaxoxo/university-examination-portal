/**
 * Shared helpers for mock services: pagination, audit entries, DTO mapping. Mock mode only.
 */
import type { MockDb, MockAttemptRecord } from "@/mocks/data";
import { currentUserId, fail, newId } from "@/mocks/db";
import type { AuditLog, AuthUser, Examination, FacultyProfile, ManagedUser, Result, Role, StudentExam, StudentProfile } from "@/types/api";
import { gradeFor } from "@/lib/format";

export function sessionUser(db: MockDb, role?: Role): ManagedUser {
  const id = currentUserId();
  const u = db.users.find((x) => x.id === id);
  if (!u || u.status !== "ACTIVE") fail(401, "NOT_AUTHENTICATED");
  if (role && u.role !== role) fail(403, "PERMISSION_DENIED");
  return u;
}

export const toAuthUser = (u: ManagedUser): AuthUser => ({ id: u.id, username: u.username, email: u.email, first_name: u.first_name, last_name: u.last_name, full_name: u.full_name, role: u.role, status: u.status });

export function toStudentProfile(u: ManagedUser, db: MockDb): StudentProfile {
  const cls = db.classes.find((c) => c.id === u.academic_class?.id);
  const extra = (u as ManagedUser & { phone?: string; address?: string });
  return {
    id: u.id, user: { id: u.id, full_name: u.full_name, email: u.email }, roll_number: u.identifier, department: u.department ?? { id: "", name: "—" }, course: u.course ?? "—",
    academic_class: { id: cls?.id ?? "", name: cls?.name ?? "—", semester: cls?.semester ?? 0 }, academic_year: u.academic_year ?? "—", phone: extra.phone ?? "+91 98200 00014", address: extra.address ?? "Hostel Block C, Room 214",
  };
}

export function toFacultyProfile(u: ManagedUser): FacultyProfile {
  const extra = (u as ManagedUser & { phone?: string; office?: string });
  return { id: u.id, user: { id: u.id, full_name: u.full_name, email: u.email }, employee_id: u.identifier, department: u.department ?? { id: "", name: "—" }, designation: u.designation, phone: extra.phone ?? "+91 98220 01024", office: extra.office ?? "Block B, Room 304", assignments: u.assignments };
}

export function audit(db: MockDb, actor: ManagedUser | null, action: string, targetType: string, targetLabel: string, outcome: AuditLog["outcome"] = "SUCCESS", metadata: AuditLog["metadata"] = {}) {
  db.audit.unshift({ id: newId("l"), timestamp: new Date().toISOString(), actor: actor ? { id: actor.id, full_name: actor.full_name } : { id: "system", full_name: "System" }, actor_role: actor?.role ?? "SYSTEM", action, target_type: targetType, target_label: targetLabel, outcome, ip_address: "127.0.0.1", metadata: { channel: "web", ...metadata } });
}

/** Close attempts whose server deadline has passed (backend policy: auto-submit). */
export function expireAttempts(db: MockDb) {
  const now = Date.now();
  for (const a of db.attempts) if (a.status === "IN_PROGRESS" && new Date(a.deadline_at).getTime() <= now) { a.status = "AUTO_SUBMITTED"; a.submitted_at = a.deadline_at; }
}

export function studentAttempt(db: MockDb, examId: string, studentId: string): MockAttemptRecord | undefined {
  return db.attempts.find((a) => a.exam_id === examId && a.student_id === studentId);
}

export function toStudentExam(e: Examination, db: MockDb, studentId: string): StudentExam {
  const a = studentAttempt(db, e.id, studentId);
  let state: StudentExam["student_state"];
  if (e.status === "CANCELLED") state = "CANCELLED";
  else if (a?.status === "IN_PROGRESS") state = "IN_PROGRESS";
  else if (e.status === "LIVE") state = a ? "COMPLETED" : "AVAILABLE";
  else if (e.status === "SCHEDULED") state = "UPCOMING";
  else state = e.status as StudentExam["student_state"];
  return {
    id: e.id, title: e.title, subject: e.subject, exam_type: e.exam_type, start_at: e.start_at, end_at: e.end_at, duration_minutes: e.duration_minutes, total_marks: e.total_marks,
    question_count: e.question_count, status: e.status, student_state: state, classes: e.classes, instructions: e.instructions,
    attempt: a ? { id: a.id, status: a.status, started_at: a.started_at, submitted_at: a.submitted_at } : null,
  };
}

export function scoreAttempt(db: MockDb, a: MockAttemptRecord) {
  const e = db.exams.find((x) => x.id === a.exam_id)!;
  let score = 0, correct = 0, incorrect = 0, unanswered = 0;
  const review: NonNullable<Result["review"]> = [];
  for (const ref of e.questions) {
    const q = db.questions.find((x) => x.id === ref.question_id);
    if (!q) continue;
    const ans = a.answers[q.id];
    const correctIds = q.options.filter((o) => o.is_correct).map((o) => o.id).sort();
    const given = [...(ans?.selected_option_ids ?? [])].sort();
    const isBlank = q.question_type === "SHORT_ANSWER" ? !ans?.text_answer : given.length === 0;
    const ok = !isBlank && (q.question_type === "SHORT_ANSWER" ? (ans?.text_answer ?? "").trim().toLowerCase() === (q.correct_text ?? "").toLowerCase() : given.join() === correctIds.join());
    if (isBlank) unanswered++; else if (ok) { correct++; score += ref.marks; } else { incorrect++; if (e.settings.negative_marking) score -= e.settings.negative_mark_value; }
    const label = (ids: string[]) => ids.map((id) => q.options.find((o) => o.id === id)?.option_text ?? "").join(", ");
    review.push({ question_text: q.question_text, your_answer: isBlank ? "Not answered" : q.question_type === "SHORT_ANSWER" ? ans?.text_answer ?? "" : label(given), correct_answer: q.question_type === "SHORT_ANSWER" ? q.correct_text ?? "" : label(correctIds), is_correct: ok, marks: ref.marks, awarded: ok ? ref.marks : 0 });
  }
  return { score: Math.max(0, score), correct, incorrect, unanswered, review };
}

export function toResult(db: MockDb, a: MockAttemptRecord, detail = false): Result {
  const e = db.exams.find((x) => x.id === a.exam_id)!;
  const published = e.status === "PUBLISHED";
  const s = scoreAttempt(db, a);
  const pct = e.total_marks ? (s.score / e.total_marks) * 100 : 0;
  const topics = new Map<string, { got: number; max: number }>();
  for (const r of e.questions) { const q = db.questions.find((x) => x.id === r.question_id); if (!q) continue; const t = topics.get(q.topic) ?? { got: 0, max: 0 }; t.max += r.marks; const ans = s.review.find((x) => x.question_text === q.question_text); if (ans?.is_correct) t.got += r.marks; topics.set(q.topic, t); }
  return {
    id: a.id, examination: { id: e.id, title: e.title }, subject: e.subject, exam_date: e.start_at, maximum_marks: e.total_marks,
    score: published ? s.score : null, percentage: published ? Math.round(pct * 10) / 10 : null, grade: published ? gradeFor(pct) : null,
    correct_count: published ? s.correct : null, incorrect_count: published ? s.incorrect : null, unanswered_count: published ? s.unanswered : null,
    publication_status: published ? "PUBLISHED" : "PENDING", published_at: published ? e.history.find((h) => h.status === "PUBLISHED")?.at ?? null : null,
    academic_period: `Semester ${e.semester} · ${e.academic_year}`, remarks: published ? db.remarks[e.id] ?? null : null,
    topic_performance: published && detail ? [...topics].map(([topic, v]) => ({ topic, percentage: v.max ? Math.round((v.got / v.max) * 100) : 0 })) : null,
    review: published && detail && e.settings.answer_review === "AFTER_PUBLICATION" ? s.review : null,
  };
}

export const facultyCanSee = (u: ManagedUser, e: Examination) => e.creator.id === u.id || u.assignments.some((a) => a.subject.id === e.subject.id && e.classes.some((c) => c.id === a.academic_class.id));
