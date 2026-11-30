/**
 * Faculty API: question bank, exams, submissions, evaluation, quizzes, analytics, announcements.
 */
import { api } from "@/lib/api/client";
import { mock, fail, newId } from "@/mocks/db";
import { appConfig } from "@/config/appConfig";
import { paginate, matches, eq, sortBy } from "@/lib/listing";
import type {
  Announcement, AnnouncementInput, ExamInput, ExamResults, Examination, FacultyAnalytics, FacultyDashboard, FacultyProfile, ListParams, Paginated,
  PracticeQuiz, Question, QuestionInput, Ref, Submission,
} from "@/types/api";
import type { MockDb } from "@/mocks/data";
import { audit, facultyCanSee, scoreAttempt, sessionUser, toFacultyProfile } from "./_mockHelpers";
import { fmtDate, gradeFor } from "@/lib/format";

const me = (db: MockDb) => sessionUser(db, "FACULTY");
const mySubjectIds = (db: MockDb) => [...new Set(me(db).assignments.map((a) => a.subject.id))];
const myClassIds = (db: MockDb) => [...new Set(me(db).assignments.map((a) => a.academic_class.id))];
function getExam(db: MockDb, id: string): Examination {
  const e = db.exams.find((x) => x.id === id);
  if (!e || !facultyCanSee(me(db), e)) fail(404, "NOT_FOUND", "This examination does not exist or is not assigned to you.");
  return e;
}
function recompute(db: MockDb, e: Examination) {
  e.question_count = e.questions.length;
  e.total_marks = e.questions.reduce((a, q) => a + q.marks, 0);
  e.assigned_count = db.users.filter((u) => u.role === "STUDENT" && u.status === "ACTIVE" && e.classes.some((c) => c.id === u.academic_class?.id)).length;
}
function validateExam(db: MockDb, input: ExamInput) {
  const d: Record<string, string[]> = {};
  if (!input.title.trim()) d["title"] = ["Title is required."];
  if (!mySubjectIds(db).includes(input.subject_id)) d["subject_id"] = ["Select one of your assigned subjects."];
  if (input.class_ids.some((c) => !myClassIds(db).includes(c))) d["class_ids"] = ["Select only classes assigned to you."];
  if (new Date(input.end_at) <= new Date(input.start_at)) d["end_at"] = ["End must be after start."];
  if (Object.keys(d).length) fail(400, "VALIDATION_ERROR", "Please correct the highlighted fields.", d);
}
function applyExam(db: MockDb, e: Examination, input: ExamInput) {
  const s = db.subjects.find((x) => x.id === input.subject_id)!;
  Object.assign(e, { title: input.title, description: input.description, exam_type: input.exam_type, academic_year: input.academic_year, semester: input.semester, start_at: input.start_at, end_at: input.end_at, duration_minutes: input.duration_minutes, instructions: input.instructions, settings: input.settings, questions: input.questions, subject: { id: s.id, name: s.name, code: s.code }, department: s.department, classes: db.classes.filter((c) => input.class_ids.includes(c.id)).map((c) => ({ id: c.id, name: c.name })), updated_at: new Date().toISOString() });
  recompute(db, e);
}
function transition(db: MockDb, id: string, from: Examination["status"][], to: Examination["status"], note: string, extraCheck?: (e: Examination) => void) {
  const u = me(db);
  const e = getExam(db, id);
  if (e.creator.id !== u.id) fail(403, "PERMISSION_DENIED", "Only the examination owner can change its status.");
  if (!from.includes(e.status)) fail(409, "INVALID_TRANSITION", `A ${e.status.toLowerCase()} examination cannot move to ${to.toLowerCase()}.`);
  extraCheck?.(e);
  e.status = to; e.updated_at = new Date().toISOString();
  e.history.push({ at: e.updated_at, status: to, actor: u.full_name, note });
  audit(db, u, `exam.${to.toLowerCase()}`, "Examination", e.title);
  return e;
}
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);

const mockFaculty = {
  dashboard: (): Promise<FacultyDashboard> => mock((db) => {
    const u = me(db);
    const exams = db.exams.filter((e) => facultyCanSee(u, e));
    const scored = exams.filter((e) => ["EVALUATED", "PUBLISHED"].includes(e.status));
    return {
      profile: toFacultyProfile(u),
      metrics: { active: exams.filter((e) => e.status === "LIVE").length, upcoming: exams.filter((e) => e.status === "SCHEDULED").length, submissions: exams.reduce((a, e) => a + e.submitted_count, 0), pending_review: exams.reduce((a, e) => a + e.pending_evaluation, 0) + exams.filter((e) => e.status === "EVALUATED").length },
      schedule: exams.filter((e) => ["SCHEDULED", "LIVE"].includes(e.status)).sort((a, b) => a.start_at.localeCompare(b.start_at)),
      recent: [...exams].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 5),
      submission_trend: exams.filter((e) => e.submitted_count > 0).sort((a, b) => a.start_at.localeCompare(b.start_at)).map((e) => ({ label: `${e.subject.code ?? ""} ${fmtDate(e.start_at).slice(0, 6)}`, value: e.submitted_count })),
      class_performance: scored.map((e) => { const att = db.attempts.filter((a) => a.exam_id === e.id); const avg = att.length ? att.reduce((s, a) => s + scoreAttempt(db, a).score, 0) / att.length : 0; return { label: `${e.subject.code ?? e.subject.name} · ${e.exam_type === "QUIZ" ? "Quiz" : "IA"}`, value: pct(avg, e.total_marks) }; }),
    };
  }),
  profile: (): Promise<FacultyProfile> => mock((db) => toFacultyProfile(me(db))),
  updateProfile: (input: { phone: string; office: string }): Promise<FacultyProfile> => mock((db) => { const u = me(db) as ReturnType<typeof me> & { phone?: string; office?: string }; u.phone = input.phone; u.office = input.office; audit(db, u, "profile.update", "FacultyProfile", u.full_name); return toFacultyProfile(u); }, { mutate: true }),
  subjects: (): Promise<Ref[]> => mock((db) => db.subjects.filter((s) => mySubjectIds(db).includes(s.id)).map((s) => ({ id: s.id, name: s.name, code: s.code }))),
  classes: (): Promise<(Ref & { subject_ids: string[] })[]> => mock((db) => { const u = me(db); return db.classes.filter((c) => myClassIds(db).includes(c.id)).map((c) => ({ id: c.id, name: c.name, subject_ids: u.assignments.filter((a) => a.academic_class.id === c.id).map((a) => a.subject.id) })); }),
  questions: (params: ListParams = {}): Promise<Paginated<Question>> => mock((db) => {
    const subj = mySubjectIds(db);
    const rows = db.questions.filter((q) => subj.includes(q.subject.id) && eq(params["subject"], q.subject.id) && eq(params["difficulty"], q.difficulty) && eq(params["question_type"], q.question_type) && (params["status"] === undefined || params["status"] === "ALL" || (params["status"] === "ACTIVE") === q.is_active) && (params["owner"] !== "MINE" || q.owner.id === me(db).id) && matches(params.search, q.question_text, q.topic) && matches(params["topic"] as string | undefined, q.topic));
    return paginate(sortBy(rows, String(params.ordering ?? "-updated_at"), { updated_at: (r) => r.updated_at, topic: (r) => r.topic }), params);
  }),
  question: (id: string): Promise<Question> => mock((db) => { const q = db.questions.find((x) => x.id === id && mySubjectIds(db).includes(x.subject.id)); if (!q) fail(404, "NOT_FOUND", "This question does not exist."); return q; }),
  createQuestion: (input: QuestionInput): Promise<Question> => mock((db) => {
    const u = me(db);
    if (!mySubjectIds(db).includes(input.subject_id)) fail(403, "PERMISSION_DENIED", "You can only add questions to your assigned subjects.");
    const s = db.subjects.find((x) => x.id === input.subject_id)!;
    const now = new Date().toISOString();
    const q: Question = { ...input, id: newId("q"), owner: { id: u.id, full_name: u.full_name }, subject: { id: s.id, name: s.name, code: s.code }, usage_count: 0, used_in_locked_exam: false, created_at: now, updated_at: now, options: input.options.map((o, i) => ({ ...o, id: newId("o"), option_order: i + 1 })) };
    db.questions.unshift(q);
    audit(db, u, "question.create", "Question", q.question_text.slice(0, 60));
    return q;
  }, { mutate: true }),
  updateQuestion: (id: string, input: QuestionInput): Promise<Question> => mock((db) => {
    const u = me(db);
    const q = db.questions.find((x) => x.id === id);
    if (!q) fail(404, "NOT_FOUND");
    if (q.owner.id !== u.id) fail(403, "PERMISSION_DENIED", "You can only edit questions you own.");
    const s = db.subjects.find((x) => x.id === input.subject_id)!;
    Object.assign(q, { ...input, subject: { id: s.id, name: s.name, code: s.code }, options: input.options.map((o, i) => ({ ...o, id: o.id || newId("o"), option_order: i + 1 })), updated_at: new Date().toISOString() });
    audit(db, u, "question.update", "Question", q.question_text.slice(0, 60));
    return q;
  }, { mutate: true }),
  deleteQuestion: (id: string): Promise<void> => mock((db) => {
    const u = me(db);
    const q = db.questions.find((x) => x.id === id);
    if (!q) fail(404, "NOT_FOUND");
    if (q.owner.id !== u.id) fail(403, "PERMISSION_DENIED", "You can only delete questions you own.");
    if (q.usage_count > 0) fail(409, "QUESTION_IN_USE", "This question is used in an examination. Deactivate it instead.");
    db.questions = db.questions.filter((x) => x.id !== id);
    audit(db, u, "question.delete", "Question", q.question_text.slice(0, 60));
  }, { mutate: true }),
  examinations: (params: ListParams = {}): Promise<Paginated<Examination>> => mock((db) => {
    const u = me(db);
    const rows = db.exams.filter((e) => facultyCanSee(u, e) && eq(params["status"], e.status) && eq(params["subject"], e.subject.id) && (params["class"] === undefined || params["class"] === "ALL" || e.classes.some((c) => c.id === params["class"])) && matches(params.search, e.title, e.subject.name));
    return paginate(sortBy(rows, String(params.ordering ?? "-start_at"), { start_at: (r) => r.start_at, title: (r) => r.title }), params);
  }),
  examination: (id: string): Promise<Examination & { question_details: Question[] }> => mock((db) => { const e = getExam(db, id); return { ...e, question_details: e.questions.map((r) => db.questions.find((q) => q.id === r.question_id)).filter((q): q is Question => Boolean(q)) }; }),
  createExamination: (input: ExamInput): Promise<Examination> => mock((db) => {
    validateExam(db, input);
    const u = me(db);
    const now = new Date().toISOString();
    const e = { id: newId("e"), creator: { id: u.id, full_name: u.full_name }, status: "DRAFT", assigned_count: 0, started_count: 0, submitted_count: 0, pending_evaluation: 0, history: [{ at: now, status: "CREATED", actor: u.full_name, note: "Examination drafted." }], created_at: now } as unknown as Examination;
    applyExam(db, e, input);
    db.exams.unshift(e);
    audit(db, u, "exam.create", "Examination", e.title);
    return e;
  }, { mutate: true }),
  updateExamination: (id: string, input: ExamInput): Promise<Examination> => mock((db) => {
    const e = getExam(db, id);
    if (e.creator.id !== me(db).id) fail(403, "PERMISSION_DENIED", "Only the owner can edit this examination.");
    if (!["DRAFT", "SCHEDULED"].includes(e.status)) fail(409, "EXAM_LOCKED", "This examination is locked because students have started or it has finished.");
    validateExam(db, input);
    applyExam(db, e, input);
    e.history.push({ at: e.updated_at, status: "EDITED", actor: me(db).full_name, note: "Configuration updated." });
    audit(db, me(db), "exam.update", "Examination", e.title);
    return e;
  }, { mutate: true }),
  schedule: (id: string) => mock((db) => transition(db, id, ["DRAFT"], "SCHEDULED", "Scheduled for target classes.", (e) => { if (!e.questions.length) fail(400, "VALIDATION_ERROR", "Add at least one question before scheduling."); if (new Date(e.start_at) < new Date()) fail(400, "VALIDATION_ERROR", "The start time must be in the future."); }), { mutate: true }),
  publish: (id: string) => mock((db) => transition(db, id, ["SCHEDULED"], "LIVE", "Opened early by owner (availability window)."), { mutate: true }),
  cancel: (id: string) => mock((db) => transition(db, id, ["DRAFT", "SCHEDULED", "LIVE"], "CANCELLED", "Cancelled by owner."), { mutate: true }),
  finalizeEvaluation: (id: string) => mock((db) => transition(db, id, ["COMPLETED"], "EVALUATED", "Evaluation finalised.", (e) => { e.pending_evaluation = 0; for (const a of db.attempts) if (a.exam_id === e.id) { a.status = "EVALUATED"; a.score = scoreAttempt(db, a).score; } }), { mutate: true }),
  submissions: (id: string, params: ListParams = {}): Promise<Paginated<Submission> & { summary: { assigned: number; started: number; submitted: number; not_started: number; pending_manual: number } }> => mock((db) => {
    const e = getExam(db, id);
    const studs = db.users.filter((u) => u.role === "STUDENT" && u.status === "ACTIVE" && e.classes.some((c) => c.id === u.academic_class?.id));
    const all: Submission[] = studs.map((s) => {
      const a = db.attempts.find((x) => x.exam_id === e.id && x.student_id === s.id);
      const hasShort = e.questions.some((r) => db.questions.find((q) => q.id === r.question_id)?.question_type === "SHORT_ANSWER");
      return { id: a?.id ?? `none-${s.id}`, student: { id: s.id, full_name: s.full_name, roll_number: s.identifier }, class_name: s.academic_class?.name ?? "—", started_at: a?.started_at ?? null, submitted_at: a?.submitted_at ?? null, status: a?.status ?? "NOT_STARTED", score: a && ["EVALUATED", "PUBLISHED"].includes(e.status) ? scoreAttempt(db, a).score : null, needs_manual: Boolean(a && e.status === "COMPLETED" && hasShort) };
    });
    const rows = all.filter((s) => eq(params["status"], s.status) && matches(params.search, s.student.full_name, s.student.roll_number));
    return { ...paginate(rows, params), summary: { assigned: all.length, started: all.filter((s) => s.status !== "NOT_STARTED").length, submitted: all.filter((s) => s.submitted_at).length, not_started: all.filter((s) => s.status === "NOT_STARTED").length, pending_manual: all.filter((s) => s.needs_manual).length } };
  }),
  results: (id: string): Promise<ExamResults> => mock((db) => {
    const e = getExam(db, id);
    if (!["EVALUATED", "PUBLISHED", "COMPLETED"].includes(e.status)) fail(409, "RESULTS_NOT_READY", "Results are available once the examination has completed.");
    const rows = db.attempts.filter((a) => a.exam_id === e.id).map((a) => { const s = db.users.find((u) => u.id === a.student_id)!; const sc = scoreAttempt(db, a).score; const p = pct(sc, e.total_marks); return { id: a.id, full_name: s.full_name, roll_number: s.identifier, class_name: s.academic_class?.name ?? "—", score: sc, percentage: p, grade: gradeFor(p), status: p >= e.settings.pass_percentage ? ("PASS" as const) : ("FAIL" as const) }; }).sort((a, b) => b.score - a.score);
    const scores = rows.map((r) => r.score).sort((a, b) => a - b);
    const median = scores.length ? (scores.length % 2 ? scores[(scores.length - 1) / 2]! : (scores[scores.length / 2 - 1]! + scores[scores.length / 2]!) / 2) : 0;
    const buckets = ["0–20%", "20–40%", "40–60%", "60–80%", "80–100%"].map((range, i) => ({ range, count: rows.filter((r) => Math.min(4, Math.floor(r.percentage / 20)) === i).length }));
    const topics = new Map<string, { got: number; max: number }>();
    for (const a of db.attempts.filter((x) => x.exam_id === e.id)) for (const r of e.questions) { const q = db.questions.find((x) => x.id === r.question_id); if (!q) continue; const t = topics.get(q.topic) ?? { got: 0, max: 0 }; t.max += r.marks; if (scoreAttempt(db, a).review.find((x) => x.question_text === q.question_text)?.is_correct) t.got += r.marks; topics.set(q.topic, t); }
    return { examination_id: e.id, publication_status: e.status === "PUBLISHED" ? "PUBLISHED" : "PENDING", average: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : 0, median, highest: scores.at(-1) ?? 0, lowest: scores[0] ?? 0, pass_percentage: pct(rows.filter((r) => r.status === "PASS").length, rows.length), maximum_marks: e.total_marks, distribution: buckets, topics: [...topics].map(([topic, v]) => ({ topic, percentage: pct(v.got, v.max) })), students: rows };
  }),
  publishResults: (id: string) => mock((db) => transition(db, id, ["EVALUATED"], "PUBLISHED", "Results released to students.", (e) => { for (const n of db.users.filter((u) => u.role === "STUDENT" && e.classes.some((c) => c.id === u.academic_class?.id))) db.notifications.unshift({ user_id: n.id, id: newId("x"), type: "RESULT_PUBLISHED", title: "Result published", body: `${e.title} result is available.`, created_at: new Date().toISOString(), is_read: false, link: "/student/results" }); }), { mutate: true }),
  quizzes: (params: ListParams = {}): Promise<Paginated<PracticeQuiz>> => mock((db) => { const subj = mySubjectIds(db); return paginate(db.practice.filter((p) => subj.includes(p.subject.id) && eq(params["subject"], p.subject.id) && eq(params["status"], p.status) && matches(params.search, p.title, p.topic)), params); }),
  saveQuiz: (input: Pick<PracticeQuiz, "title" | "topic" | "difficulty" | "instant_feedback" | "show_explanations" | "question_ids"> & { subject_id: string; id?: string; status?: PracticeQuiz["status"] }): Promise<PracticeQuiz> => mock((db) => {
    const u = me(db);
    if (!input.title.trim() || input.question_ids.length === 0) fail(400, "VALIDATION_ERROR", "Please correct the highlighted fields.", { ...(input.title.trim() ? {} : { title: ["Title is required."] }), ...(input.question_ids.length ? {} : { question_ids: ["Select at least one question."] }) });
    const s = db.subjects.find((x) => x.id === input.subject_id)!;
    const existing = input.id ? db.practice.find((p) => p.id === input.id) : undefined;
    const q: PracticeQuiz = { id: existing?.id ?? newId("p"), title: input.title, topic: input.topic, difficulty: input.difficulty, instant_feedback: input.instant_feedback, show_explanations: input.show_explanations, question_ids: input.question_ids, question_count: input.question_ids.length, estimated_minutes: input.question_ids.length * 2, subject: { id: s.id, name: s.name, code: s.code }, status: input.status ?? existing?.status ?? "DRAFT", attempt_count: existing?.attempt_count ?? 0, average_score: existing?.average_score ?? null, owner: { id: u.id, full_name: u.full_name }, updated_at: new Date().toISOString() };
    db.practice = existing ? db.practice.map((p) => (p.id === q.id ? q : p)) : [q, ...db.practice];
    audit(db, u, existing ? "quiz.update" : "quiz.create", "PracticeQuiz", q.title);
    return q;
  }, { mutate: true }),
  setQuizStatus: (id: string, status: PracticeQuiz["status"]): Promise<PracticeQuiz> => mock((db) => { const p = db.practice.find((x) => x.id === id); if (!p) fail(404, "NOT_FOUND"); p.status = status; p.updated_at = new Date().toISOString(); audit(db, me(db), `quiz.${status.toLowerCase()}`, "PracticeQuiz", p.title); return p; }, { mutate: true }),
  analytics: (params: ListParams = {}): Promise<FacultyAnalytics> => mock((db) => {
    const u = me(db);
    const exams = db.exams.filter((e) => facultyCanSee(u, e) && ["EVALUATED", "PUBLISHED"].includes(e.status) && eq(params["subject"], e.subject.id) && (params["class"] === undefined || params["class"] === "ALL" || e.classes.some((c) => c.id === params["class"])));
    const att = (e: Examination) => db.attempts.filter((a) => a.exam_id === e.id && (params["class"] === undefined || params["class"] === "ALL" || db.users.find((s) => s.id === a.student_id)?.academic_class?.id === params["class"]));
    const avg = (e: Examination) => { const a = att(e); return a.length ? pct(a.reduce((s, x) => s + scoreAttempt(db, x).score, 0) / a.length, e.total_marks) : 0; };
    const classMap = new Map<string, number[]>();
    for (const e of exams) for (const a of att(e)) { const cn = db.users.find((s) => s.id === a.student_id)?.academic_class?.name ?? "—"; classMap.set(cn, [...(classMap.get(cn) ?? []), pct(scoreAttempt(db, a).score, e.total_marks)]); }
    const topicMap = new Map<string, number[]>();
    for (const e of exams) for (const a of att(e)) for (const r of scoreAttempt(db, a).review) { const q = db.questions.find((x) => x.question_text === r.question_text); if (q) topicMap.set(q.topic, [...(topicMap.get(q.topic) ?? []), r.is_correct ? 100 : 0]); }
    const mean = (v: number[]) => (v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : 0);
    const sorted = [...exams].sort((a, b) => a.start_at.localeCompare(b.start_at));
    return { score_trend: sorted.map((e) => ({ label: `${e.subject.code} ${fmtDate(e.start_at).slice(0, 6)}`, value: avg(e) })), class_comparison: [...classMap].map(([label, v]) => ({ label, value: mean(v) })), topic_performance: [...topicMap].map(([label, v]) => ({ label, value: mean(v) })).sort((a, b) => a.value - b.value), participation: sorted.map((e) => ({ label: `${e.subject.code} ${fmtDate(e.start_at).slice(0, 6)}`, value: pct(e.submitted_count, e.assigned_count || 1) })), overall_average: mean(exams.map(avg)), participation_rate: mean(sorted.map((e) => pct(e.submitted_count, e.assigned_count || 1))) };
  }),
  announcements: (params: ListParams = {}): Promise<Paginated<Announcement>> => mock((db) => { const u = me(db); return paginate(db.announcements.filter((a) => (a.author.id === u.id || (a.status === "PUBLISHED" && (a.audience === "ALL" || a.audience === "FACULTY"))) && eq(params["status"], a.status) && matches(params.search, a.title)).sort((a, b) => b.updated_at.localeCompare(a.updated_at)), params); }),
  saveAnnouncement: (input: AnnouncementInput & { id?: string; status: Announcement["status"] }): Promise<Announcement> => mock((db) => {
    const u = me(db);
    if (input.audience !== "CLASSES" || input.audience_class_ids.some((c) => !myClassIds(db).includes(c)) || input.audience_class_ids.length === 0) fail(400, "VALIDATION_ERROR", "Please correct the highlighted fields.", { audience_class_ids: ["Choose at least one of your assigned classes."] });
    const existing = input.id ? db.announcements.find((a) => a.id === input.id && a.author.id === u.id) : undefined;
    const now = new Date().toISOString();
    const a: Announcement = { ...(existing ?? { id: newId("n"), attachments: [], author: { id: u.id, full_name: u.full_name, role: "FACULTY" as const } }), ...input, id: existing?.id ?? newId("n"), published_at: input.status === "PUBLISHED" ? existing?.published_at ?? now : existing?.published_at ?? null, updated_at: now } as Announcement;
    db.announcements = existing ? db.announcements.map((x) => (x.id === a.id ? a : x)) : [a, ...db.announcements];
    audit(db, u, `announcement.${input.status === "PUBLISHED" ? "publish" : input.status === "ARCHIVED" ? "archive" : "save"}`, "Announcement", a.title);
    return a;
  }, { mutate: true }),
};

const liveFaculty: typeof mockFaculty = {
  dashboard: () => api.get("/faculty/dashboard/"),
  profile: () => api.get("/faculty/profile/"),
  updateProfile: (input) => api.patch("/faculty/profile/", input),
  subjects: () => api.get("/faculty/subjects/"),
  classes: () => api.get("/faculty/classes/"),
  questions: (params = {}) => api.get("/faculty/questions/", params),
  question: (id) => api.get(`/faculty/questions/${id}/`),
  createQuestion: (input) => api.post("/faculty/questions/", input),
  updateQuestion: (id, input) => api.patch(`/faculty/questions/${id}/`, input),
  deleteQuestion: (id) => api.del(`/faculty/questions/${id}/`),
  examinations: (params = {}) => api.get("/faculty/examinations/", params),
  examination: (id) => api.get(`/faculty/examinations/${id}/`),
  createExamination: (input) => api.post("/faculty/examinations/", input),
  updateExamination: (id, input) => api.patch(`/faculty/examinations/${id}/`, input),
  schedule: (id) => api.post(`/faculty/examinations/${id}/schedule/`),
  publish: (id) => api.post(`/faculty/examinations/${id}/publish/`),
  cancel: (id) => api.post(`/faculty/examinations/${id}/cancel/`),
  finalizeEvaluation: (id) => api.post(`/faculty/examinations/${id}/evaluate/`),
  submissions: (id, params = {}) => api.get(`/faculty/examinations/${id}/submissions/`, params),
  results: (id) => api.get(`/faculty/examinations/${id}/results/`),
  publishResults: (id) => api.post(`/faculty/examinations/${id}/results/publish/`),
  quizzes: (params = {}) => api.get("/faculty/quizzes/", params),
  saveQuiz: (input) => (input.id ? api.patch(`/faculty/quizzes/${input.id}/`, input) : api.post("/faculty/quizzes/", input)),
  setQuizStatus: (id, status) => api.patch(`/faculty/quizzes/${id}/`, { status }),
  analytics: (params = {}) => api.get("/faculty/analytics/", params),
  announcements: (params = {}) => api.get("/faculty/announcements/", params),
  saveAnnouncement: (input) => (input.id ? api.patch(`/faculty/announcements/${input.id}/`, input) : api.post("/faculty/announcements/", input)),
};

export const facultyService = appConfig.useMockData ? mockFaculty : liveFaculty;
