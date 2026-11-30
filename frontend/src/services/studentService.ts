/**
 * Student API: exams, attempts (start/save/submit), practice, results, analytics. Never exposes answer keys.
 */
import { api } from "@/lib/api/client";
import { mock, fail, newId } from "@/mocks/db";
import { appConfig } from "@/config/appConfig";
import { paginate, matches, eq, sortBy } from "@/lib/listing";
import type {
  AnswerSaveItem, AnswerSaveResponse, Attempt, HistoryItem, ListParams, Paginated, PracticeAttempt, PracticeFeedback, PracticeQuiz, PracticeSummary,
  Result, StudentAnalytics, StudentDashboard, StudentExam, StudentProfile, SubmitResponse, Ref,
} from "@/types/api";
import type { MockDb } from "@/mocks/data";
import { audit, expireAttempts, sessionUser, toResult, toStudentExam, toStudentProfile } from "./_mockHelpers";
import { fmtDate } from "@/lib/format";

function myExams(db: MockDb): StudentExam[] {
  expireAttempts(db);
  const u = sessionUser(db, "STUDENT");
  return db.exams.filter((e) => e.status !== "DRAFT" && e.classes.some((c) => c.id === u.academic_class?.id)).map((e) => toStudentExam(e, db, u.id));
}
function myResults(db: MockDb): Result[] {
  const u = sessionUser(db, "STUDENT");
  return db.attempts.filter((a) => a.student_id === u.id && a.status !== "IN_PROGRESS").map((a) => toResult(db, a)).sort((a, b) => b.exam_date.localeCompare(a.exam_date));
}
function buildAttempt(db: MockDb, attemptId: string): Attempt {
  expireAttempts(db);
  const u = sessionUser(db, "STUDENT");
  const a = db.attempts.find((x) => x.id === attemptId && x.student_id === u.id);
  if (!a) fail(404, "NOT_FOUND", "This attempt does not exist.");
  const e = db.exams.find((x) => x.id === a.exam_id)!;
  return {
    attempt_id: a.id, examination_id: e.id, title: e.title, subject: e.subject, status: a.status, started_at: a.started_at, deadline_at: a.deadline_at, server_time: new Date().toISOString(), submitted_at: a.submitted_at,
    // Student payload: never includes is_correct, answer keys or explanations.
    questions: e.questions.map((r) => {
      const q = db.questions.find((x) => x.id === r.question_id)!;
      const ans = a.answers[q.id];
      return { id: q.id, order: r.order, question_type: q.question_type, question_text: q.question_text, marks: r.marks, options: q.options.map((o) => ({ id: o.id, text: o.option_text })), answer: ans ? { selected_option_ids: ans.selected_option_ids, text_answer: ans.text_answer } : null, is_marked_for_review: ans?.is_marked_for_review ?? false };
    }),
  };
}
const pts = (rows: Result[]) => rows.filter((r) => r.percentage !== null).reverse().map((r) => ({ label: fmtDate(r.exam_date).slice(0, 6), value: r.percentage ?? 0 }));
function subjectAverages(rows: Result[]) {
  const m = new Map<string, number[]>();
  for (const r of rows) if (r.percentage !== null) m.set(r.subject.name, [...(m.get(r.subject.name) ?? []), r.percentage]);
  return [...m].map(([label, v]) => ({ label, value: Math.round(v.reduce((a, b) => a + b, 0) / v.length) }));
}

const mockStudent = {
  dashboard: (): Promise<StudentDashboard> => mock((db) => {
    const u = sessionUser(db, "STUDENT");
    const exams = myExams(db);
    const results = myResults(db);
    const upcoming = exams.filter((e) => ["UPCOMING", "AVAILABLE", "IN_PROGRESS"].includes(e.student_state)).sort((a, b) => a.start_at.localeCompare(b.start_at));
    return {
      profile: toStudentProfile(u, db),
      metrics: { upcoming: exams.filter((e) => e.student_state === "UPCOMING").length, available: exams.filter((e) => e.student_state === "AVAILABLE" || e.student_state === "IN_PROGRESS").length, completed: results.length, published_results: results.filter((r) => r.publication_status === "PUBLISHED").length },
      next_exam: upcoming[0] ?? null, upcoming, recent_results: results.slice(0, 5), score_trend: pts(results), subject_performance: subjectAverages(results),
      announcements: db.announcements.filter((a) => a.status === "PUBLISHED" && (a.audience === "ALL" || a.audience === "STUDENTS")).slice(0, 3),
    };
  }),
  profile: (): Promise<StudentProfile> => mock((db) => toStudentProfile(sessionUser(db, "STUDENT"), db)),
  updateProfile: (input: { phone: string; address: string }): Promise<StudentProfile> => mock((db) => {
    const u = sessionUser(db, "STUDENT") as ReturnType<typeof sessionUser> & { phone?: string; address?: string };
    u.phone = input.phone; u.address = input.address; u.updated_at = new Date().toISOString();
    audit(db, u, "profile.update", "StudentProfile", u.full_name);
    return toStudentProfile(u, db);
  }, { mutate: true }),
  subjects: (): Promise<Ref[]> => mock((db) => { const u = sessionUser(db, "STUDENT"); return db.subjects.filter((s) => s.class_ids.includes(u.academic_class?.id ?? "")).map((s) => ({ id: s.id, name: s.name, code: s.code })); }),
  examinations: (params: ListParams = {}): Promise<Paginated<StudentExam>> => mock((db) => {
    const rows = myExams(db).filter((e) => (params["state"] === "COMPLETED" ? ["COMPLETED", "EVALUATED", "PUBLISHED"].includes(e.student_state) : eq(params["state"], e.student_state)) && eq(params["subject"], e.subject.id) && eq(params["exam_type"], e.exam_type) && matches(params.search, e.title, e.subject.name) && (!params["date_from"] || e.start_at >= String(params["date_from"])));
    return paginate(sortBy(rows, String(params.ordering ?? "-start_at"), { start_at: (r) => r.start_at, title: (r) => r.title }), params);
  }, { mutate: true }),
  examination: (id: string): Promise<StudentExam> => mock((db) => { const e = myExams(db).find((x) => x.id === id); if (!e) fail(404, "NOT_FOUND", "This examination is not assigned to you or does not exist."); return e; }, { mutate: true }),
  startExamination: (id: string): Promise<Attempt> => mock((db) => {
    const u = sessionUser(db, "STUDENT");
    const e = db.exams.find((x) => x.id === id && x.classes.some((c) => c.id === u.academic_class?.id));
    if (!e) fail(404, "NOT_FOUND");
    expireAttempts(db);
    const existing = db.attempts.find((a) => a.exam_id === id && a.student_id === u.id);
    if (existing?.status === "IN_PROGRESS") return buildAttempt(db, existing.id);
    if (existing) fail(409, "ATTEMPT_LIMIT_REACHED", "You have already submitted this examination.");
    if (e.status !== "LIVE") fail(409, "EXAM_NOT_AVAILABLE", e.status === "SCHEDULED" ? `This examination opens on ${fmtDate(e.start_at)}.` : "This examination is no longer available.");
    const now = Date.now();
    const deadline = Math.min(now + e.duration_minutes * 60000, new Date(e.end_at).getTime());
    const a = { id: newId("t"), exam_id: id, student_id: u.id, status: "IN_PROGRESS" as const, started_at: new Date(now).toISOString(), deadline_at: new Date(deadline).toISOString(), submitted_at: null, answers: {}, score: null };
    db.attempts.push(a); e.started_count++;
    audit(db, u, "attempt.start", "Attempt", e.title);
    return buildAttempt(db, a.id);
  }, { mutate: true }),
  attempt: (attemptId: string): Promise<Attempt> => mock((db) => buildAttempt(db, attemptId), { mutate: true }),
  saveAnswers: (attemptId: string, body: { answers: AnswerSaveItem[]; client_request_id: string }): Promise<AnswerSaveResponse> => mock((db) => {
    expireAttempts(db);
    const u = sessionUser(db, "STUDENT");
    const a = db.attempts.find((x) => x.id === attemptId && x.student_id === u.id);
    if (!a) fail(404, "NOT_FOUND");
    if (a.status !== "IN_PROGRESS") fail(409, "ATTEMPT_CLOSED", "This attempt is closed. Answers can no longer be changed.");
    const e = db.exams.find((x) => x.id === a.exam_id)!;
    for (const item of body.answers) {
      if (!e.questions.some((q) => q.question_id === item.question_id)) fail(400, "VALIDATION_ERROR", "Question does not belong to this examination.");
      a.answers[item.question_id] = { selected_option_ids: item.selected_option_ids, text_answer: item.text_answer, is_marked_for_review: item.is_marked_for_review };
    }
    return { saved: true, saved_at: new Date().toISOString(), attempt_status: a.status };
  }, { mutate: true }),
  submit: (attemptId: string, _body: { confirm: true; client_request_id: string }): Promise<SubmitResponse> => mock((db) => {
    expireAttempts(db);
    const u = sessionUser(db, "STUDENT");
    const a = db.attempts.find((x) => x.id === attemptId && x.student_id === u.id);
    if (!a) fail(404, "NOT_FOUND");
    if (a.status === "IN_PROGRESS") { // idempotent: repeated submits return the same record
      a.status = "SUBMITTED"; a.submitted_at = new Date().toISOString();
      const e = db.exams.find((x) => x.id === a.exam_id); if (e) e.submitted_count++;
      audit(db, u, "attempt.submit", "Attempt", e?.title ?? a.id);
    }
    return { attempt_id: a.id, status: a.status, submitted_at: a.submitted_at ?? new Date().toISOString(), result_status: "PENDING" };
  }, { mutate: true }),
  practiceList: (params: ListParams = {}): Promise<Paginated<PracticeQuiz> & { recent: { quiz_title: string; at: string; score: number | null; total: number }[] }> => mock((db) => {
    const u = sessionUser(db, "STUDENT");
    const subj = db.subjects.filter((s) => s.class_ids.includes(u.academic_class?.id ?? "")).map((s) => s.id);
    const qc = params["question_count"];
    const rows = db.practice.filter((p) => p.status === "ACTIVE" && subj.includes(p.subject.id) && eq(params["subject"], p.subject.id) && eq(params["difficulty"], p.difficulty) && matches(params.search, p.title, p.topic, p.subject.name) && (qc === undefined || qc === "ALL" || (qc === "SHORT" ? p.question_count <= 4 : p.question_count > 4)));
    const recent = db.practiceAttempts.filter((p) => p.student_id === u.id && p.finished_at).sort((a, b) => b.started_at.localeCompare(a.started_at)).slice(0, 5).map((p) => ({ quiz_title: db.practice.find((q) => q.id === p.quiz_id)?.title ?? "Practice", at: p.finished_at ?? p.started_at, score: p.score, total: p.total }));
    return { ...paginate(rows, { ...params, page_size: 9 }), recent };
  }),
  practice: (id: string): Promise<PracticeQuiz> => mock((db) => { const p = db.practice.find((x) => x.id === id && x.status === "ACTIVE"); if (!p) fail(404, "NOT_FOUND", "This practice quiz is not available."); return p; }),
  startPractice: (id: string): Promise<PracticeAttempt> => mock((db) => {
    const u = sessionUser(db, "STUDENT");
    const quiz = db.practice.find((x) => x.id === id && x.status === "ACTIVE");
    if (!quiz) fail(404, "NOT_FOUND");
    const pa = { id: newId("pa"), quiz_id: id, student_id: u.id, started_at: new Date().toISOString(), finished_at: null, score: null, total: quiz.question_ids.length };
    db.practiceAttempts.push(pa);
    return { id: pa.id, quiz, started_at: pa.started_at, questions: quiz.question_ids.map((qid, i) => { const q = db.questions.find((x) => x.id === qid)!; return { id: q.id, order: i + 1, question_type: q.question_type, question_text: q.question_text, marks: q.default_marks, options: q.options.map((o) => ({ id: o.id, text: o.option_text })) }; }) };
  }, { mutate: true }),
  savePracticeAnswer: (attemptId: string, item: AnswerSaveItem): Promise<{ saved: boolean; feedback: PracticeFeedback | null }> => mock((db) => {
    const pa = db.practiceAttempts.find((x) => x.id === attemptId);
    if (!pa) fail(404, "NOT_FOUND");
    const quiz = db.practice.find((x) => x.id === pa.quiz_id)!;
    return { saved: true, feedback: quiz.instant_feedback ? practiceFeedback(db, item) : null };
  }),
  submitPractice: (attemptId: string, answers: AnswerSaveItem[]): Promise<PracticeSummary> => mock((db) => {
    const pa = db.practiceAttempts.find((x) => x.id === attemptId);
    if (!pa) fail(404, "NOT_FOUND");
    const quiz = db.practice.find((x) => x.id === pa.quiz_id)!;
    const fb = quiz.question_ids.map((qid) => practiceFeedback(db, answers.find((a) => a.question_id === qid) ?? { question_id: qid, selected_option_ids: [], text_answer: null, is_marked_for_review: false }));
    const unanswered = quiz.question_ids.filter((qid) => { const a = answers.find((x) => x.question_id === qid); return !a || (a.selected_option_ids.length === 0 && !a.text_answer); }).length;
    const correct = fb.filter((f) => f.is_correct).length;
    pa.finished_at = new Date().toISOString(); pa.score = correct; quiz.attempt_count++;
    return { score: correct, total: fb.length, correct, incorrect: fb.length - correct - unanswered, unanswered, feedback: quiz.show_explanations ? fb : fb.map((f) => ({ ...f, explanation: null })) };
  }, { mutate: true }),
  results: (params: ListParams = {}): Promise<Paginated<Result> & { summary: { published: number; average: number | null; best: number | null; trend: number | null } }> => mock((db) => {
    const all = myResults(db);
    const pub = all.filter((r) => r.percentage !== null);
    const avg = pub.length ? pub.reduce((a, r) => a + (r.percentage ?? 0), 0) / pub.length : null;
    const trend = pub.length >= 2 ? (pub[0]!.percentage ?? 0) - (pub[1]!.percentage ?? 0) : null;
    const rows = all.filter((r) => eq(params["subject"], r.subject.id) && eq(params["status"], r.publication_status) && matches(params.search, r.examination.title));
    return { ...paginate(rows, params), summary: { published: pub.length, average: avg, best: pub.length ? Math.max(...pub.map((r) => r.percentage ?? 0)) : null, trend } };
  }),
  result: (id: string): Promise<Result> => mock((db) => {
    const u = sessionUser(db, "STUDENT");
    const a = db.attempts.find((x) => x.id === id && x.student_id === u.id && x.status !== "IN_PROGRESS");
    if (!a) fail(404, "NOT_FOUND", "This result does not exist.");
    return toResult(db, a, true);
  }),
  history: (params: ListParams = {}): Promise<Paginated<HistoryItem>> => mock((db) => {
    const u = sessionUser(db, "STUDENT");
    const ex: HistoryItem[] = db.attempts.filter((a) => a.student_id === u.id).map((a) => { const r = toResult(db, a); const e = db.exams.find((x) => x.id === a.exam_id)!; return { id: a.id, at: a.submitted_at ?? a.started_at, activity: "EXAMINATION", title: e.title, subject: e.subject, status: a.status === "IN_PROGRESS" ? "IN_PROGRESS" : r.publication_status === "PUBLISHED" ? "PUBLISHED" : "AWAITING_PUBLICATION", score: r.score !== null ? `${r.score}/${r.maximum_marks}` : null, link: a.status === "IN_PROGRESS" ? `/student/examinations/${e.id}` : `/student/results/${a.id}` }; });
    const pr: HistoryItem[] = db.practiceAttempts.filter((p) => p.student_id === u.id && p.finished_at).map((p) => { const q = db.practice.find((x) => x.id === p.quiz_id)!; return { id: p.id, at: p.finished_at ?? p.started_at, activity: "PRACTICE", title: q.title, subject: q.subject, status: "COMPLETED", score: `${p.score ?? 0}/${p.total}`, link: `/student/practice/${q.id}` }; });
    const rows = [...ex, ...pr].filter((h) => eq(params["activity"], h.activity) && eq(params["subject"], h.subject.id) && matches(params.search, h.title)).sort((a, b) => b.at.localeCompare(a.at));
    return paginate(rows, params);
  }),
  analytics: (params: ListParams = {}): Promise<StudentAnalytics> => mock((db) => {
    const u = sessionUser(db, "STUDENT");
    const since = params["range"] === "90" ? Date.now() - 90 * 864e5 : 0;
    const rows = myResults(db).filter((r) => r.percentage !== null && eq(params["subject"], r.subject.id) && new Date(r.exam_date).getTime() >= since);
    const detail = db.attempts.filter((a) => a.student_id === u.id && rows.some((r) => r.id === a.id)).map((a) => toResult(db, a, true));
    const topics = new Map<string, number[]>();
    for (const d of detail) for (const t of d.topic_performance ?? []) topics.set(t.topic, [...(topics.get(t.topic) ?? []), t.percentage]);
    const topic_performance = [...topics].map(([label, v]) => ({ label, value: Math.round(v.reduce((a, b) => a + b, 0) / v.length) })).sort((a, b) => b.value - a.value);
    const correct = detail.reduce((a, d) => a + (d.correct_count ?? 0), 0), attempted = detail.reduce((a, d) => a + (d.correct_count ?? 0) + (d.incorrect_count ?? 0), 0);
    return {
      score_trend: pts(rows), subject_comparison: subjectAverages(rows), topic_performance, accuracy: attempted ? Math.round((correct / attempted) * 100) : 0, attempts: rows.length,
      practice_attempts: db.practiceAttempts.filter((p) => p.student_id === u.id && p.finished_at).length, average: rows.length ? Math.round(rows.reduce((a, r) => a + (r.percentage ?? 0), 0) / rows.length) : 0,
      strengths: topic_performance.filter((t) => t.value >= 75).slice(0, 3).map((t) => `${t.label} — average ${t.value}% across published results`),
      improvements: topic_performance.filter((t) => t.value < 60).slice(-3).map((t) => `${t.label} — average ${t.value}% across published results`),
    };
  }),
};

function practiceFeedback(db: MockDb, item: AnswerSaveItem): PracticeFeedback {
  const q = db.questions.find((x) => x.id === item.question_id)!;
  const correctIds = q.options.filter((o) => o.is_correct).map((o) => o.id);
  const ok = q.question_type === "SHORT_ANSWER" ? (item.text_answer ?? "").trim().toLowerCase() === (q.correct_text ?? "").toLowerCase() : [...item.selected_option_ids].sort().join() === [...correctIds].sort().join();
  return { question_id: q.id, is_correct: ok, correct_option_ids: correctIds, correct_text: q.correct_text, explanation: q.explanation };
}

const liveStudent: typeof mockStudent = {
  dashboard: () => api.get("/student/dashboard/"),
  profile: () => api.get("/student/profile/"),
  updateProfile: (input) => api.patch("/student/profile/", input),
  subjects: () => api.get("/student/subjects/"),
  examinations: (params = {}) => api.get("/student/examinations/", params),
  examination: (id) => api.get(`/student/examinations/${id}/`),
  startExamination: (id) => api.post(`/student/examinations/${id}/start/`),
  attempt: (id) => api.get(`/student/attempts/${id}/`),
  saveAnswers: (id, body) => api.patch(`/student/attempts/${id}/answers/`, body),
  submit: (id, body) => api.post(`/student/attempts/${id}/submit/`, body),
  practiceList: (params = {}) => api.get("/student/practice/", params),
  practice: (id) => api.get(`/student/practice/${id}/`),
  startPractice: (id) => api.post(`/student/practice/${id}/start/`),
  savePracticeAnswer: (id, item) => api.patch(`/student/practice-attempts/${id}/answers/`, { answers: [item] }),
  submitPractice: (id, answers) => api.post(`/student/practice-attempts/${id}/submit/`, { answers }),
  results: (params = {}) => api.get("/student/results/", params),
  result: (id) => api.get(`/student/results/${id}/`),
  history: (params = {}) => api.get("/student/history/", params),
  analytics: (params = {}) => api.get("/student/analytics/", params),
};

export const studentService = appConfig.useMockData ? mockStudent : liveStudent;
