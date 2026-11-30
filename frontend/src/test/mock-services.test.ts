import { beforeEach, describe, expect, it } from "vitest";
import { authService } from "@/services/authService";
import { studentService } from "@/services/studentService";
import { facultyService } from "@/services/facultyService";
import { resetDb, mockSession, getDb } from "@/mocks/db";
import { DEMO_PASSWORD } from "@/mocks/data";
import { isApiError } from "@/lib/api/errors";
import { scoreAttempt } from "@/services/_mockHelpers";

const login = (email: string, portal: "STUDENT" | "FACULTY" | "ADMIN") => authService.login({ username_or_email: email, password: DEMO_PASSWORD, portal });

beforeEach(() => { window.sessionStorage.clear(); resetDb(); mockSession.clear(); });

describe("portal sign-in", () => {
  it("rejects an account signing in through another role's portal", async () => {
    const err = await login("student.demo@university.test", "ADMIN").catch((e: unknown) => e);
    expect(isApiError(err) && err.status === 403 && err.code === "PORTAL_ROLE_MISMATCH").toBe(true);
    expect(mockSession.get()).toBeNull();
  });
  it("uses one generic message for unknown accounts and wrong passwords", async () => {
    const a = await authService.login({ username_or_email: "nobody@x.test", password: "x", portal: "STUDENT" }).catch((e: unknown) => e);
    const b = await authService.login({ username_or_email: "student.demo@university.test", password: "wrong", portal: "STUDENT" }).catch((e: unknown) => e);
    expect(isApiError(a) && isApiError(b) && a.message === b.message).toBe(true);
  });
  it("blocks suspended accounts", async () => {
    const err = await login("suspended.demo@university.test", "STUDENT").catch((e: unknown) => e);
    expect(isApiError(err) && err.code).toBe("ACCOUNT_SUSPENDED");
  });
});

describe("examination attempt", () => {
  it("never sends answer keys to the student and resumes the same attempt", async () => {
    await login("student.demo@university.test", "STUDENT");
    const live = getDb().exams.find((e) => e.status === "LIVE")!;
    const a1 = await studentService.startExamination(live.id);
    expect(JSON.stringify(a1)).not.toMatch(/is_correct|correct_text|explanation/);
    const a2 = await studentService.startExamination(live.id);
    expect(a2.attempt_id).toBe(a1.attempt_id);
    expect(a2.deadline_at).toBe(a1.deadline_at);
  });
  it("makes submit idempotent and rejects answers after submission", async () => {
    await login("student.demo@university.test", "STUDENT");
    const live = getDb().exams.find((e) => e.status === "LIVE")!;
    const a = await studentService.startExamination(live.id);
    const before = getDb().exams.find((e) => e.id === live.id)!.submitted_count;
    await studentService.submit(a.attempt_id, { confirm: true, client_request_id: "1" });
    await studentService.submit(a.attempt_id, { confirm: true, client_request_id: "2" });
    expect(getDb().exams.find((e) => e.id === live.id)!.submitted_count).toBe(before + 1);
    const err = await studentService.saveAnswers(a.attempt_id, { answers: [], client_request_id: "3" }).catch((e: unknown) => e);
    expect(isApiError(err) && err.code).toBe("ATTEMPT_CLOSED");
  });
});

describe("results visibility", () => {
  it("hides scores of unpublished results from students", async () => {
    await login("student.demo@university.test", "STUDENT");
    const res = await studentService.results({ page_size: 50 });
    const pending = res.results.filter((r) => r.publication_status === "PENDING");
    expect(pending.length).toBeGreaterThan(0);
    expect(pending.every((r) => r.score === null && r.percentage === null && r.grade === null)).toBe(true);
  });
});

describe("scoring", () => {
  it("grades multiple choice by exact match with no partial credit", () => {
    const db = getDb();
    const exam = db.exams.find((e) => e.status === "LIVE")!;
    const q = db.questions.find((x) => x.question_type === "MULTIPLE_CHOICE" && exam.questions.some((r) => r.question_id === x.id))!;
    const correct = q.options.filter((o) => o.is_correct).map((o) => o.id);
    const base = { id: "t", exam_id: exam.id, student_id: "s", status: "SUBMITTED" as const, started_at: "", deadline_at: "", submitted_at: null, score: null };
    const partial = scoreAttempt(db, { ...base, answers: { [q.id]: { selected_option_ids: correct.slice(0, 1), text_answer: null, is_marked_for_review: false } } });
    const full = scoreAttempt(db, { ...base, answers: { [q.id]: { selected_option_ids: correct, text_answer: null, is_marked_for_review: false } } });
    const marks = exam.questions.find((r) => r.question_id === q.id)!.marks;
    expect(partial.score).toBe(0);
    expect(full.score).toBe(marks);
  });
});

describe("faculty permissions", () => {
  it("prevents editing a question owned by someone else", async () => {
    await login("faculty.demo@university.test", "FACULTY");
    const meId = mockSession.get();
    const subjects = await facultyService.subjects();
    const other = getDb().questions.find((q) => q.owner.id !== meId && subjects.some((s) => s.id === q.subject.id));
    if (!other) return;
    const err = await facultyService.updateQuestion(other.id, { subject_id: other.subject.id, topic: other.topic, difficulty: other.difficulty, question_type: other.question_type, question_text: other.question_text, explanation: other.explanation, default_marks: other.default_marks, is_active: other.is_active, options: other.options, correct_text: other.correct_text }).catch((e: unknown) => e);
    expect(isApiError(err) && err.status).toBe(403);
  });
});
