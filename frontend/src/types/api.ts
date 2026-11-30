// Shared API contract types (see master specification, section "Field and enum consistency").
export type Role = "STUDENT" | "FACULTY" | "ADMIN";
export type AccountStatus = "ACTIVE" | "PENDING" | "SUSPENDED" | "DEACTIVATED";
export type ExamStatus = "DRAFT" | "SCHEDULED" | "LIVE" | "COMPLETED" | "EVALUATED" | "PUBLISHED" | "CANCELLED";
export type AttemptStatus = "IN_PROGRESS" | "SUBMITTED" | "AUTO_SUBMITTED" | "EVALUATED" | "ABANDONED";
export type PublicationStatus = "PENDING" | "PUBLISHED" | "WITHHELD";
export type QuestionType = "SINGLE_CHOICE" | "MULTIPLE_CHOICE" | "TRUE_FALSE" | "SHORT_ANSWER";
export type Difficulty = "EASY" | "MEDIUM" | "HARD";
export type Priority = "NORMAL" | "IMPORTANT" | "URGENT";
export type AnnouncementStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type ExamType = "INTERNAL" | "MIDTERM" | "END_SEMESTER" | "QUIZ" | "PRACTICAL";
/** Student-facing derived availability label. */
export type StudentExamState = "UPCOMING" | "AVAILABLE" | "LIVE" | "IN_PROGRESS" | "COMPLETED" | "EVALUATED" | "PUBLISHED" | "CANCELLED";

export interface Paginated<T> { count: number; next: string | null; previous: string | null; results: T[] }
export interface ListParams { page?: number; page_size?: number; search?: string; ordering?: string; [key: string]: string | number | boolean | undefined }

export interface ApiErrorBody { error: { code: string; message: string; details?: Record<string, string[]>; request_id?: string } }

export interface Ref { id: string; name: string; code?: string }

export interface AuthUser {
  id: string; username: string; email: string; first_name: string; last_name: string; full_name: string;
  role: Role; status: AccountStatus;
}

export interface Department { id: string; name: string; code: string; description: string; is_active: boolean; class_count: number; subject_count: number; faculty_count: number; created_at: string; updated_at: string }
export interface AcademicClass { id: string; name: string; department: Ref; course: string; semester: number; academic_year: string; student_count: number; is_active: boolean; subject_ids: string[]; created_at: string; updated_at: string }
export interface Subject { id: string; name: string; code: string; department: Ref; semester: number | null; credits: number | null; class_ids: string[]; faculty_ids: string[]; is_active: boolean; description: string; created_at: string; updated_at: string }

export interface StudentProfile {
  id: string; user: { id: string; full_name: string; email: string }; roll_number: string; department: Ref; course: string;
  academic_class: { id: string; name: string; semester: number }; academic_year: string; phone: string; address: string;
}
export interface FacultyProfile {
  id: string; user: { id: string; full_name: string; email: string }; employee_id: string; department: Ref; designation: string | null;
  phone: string; office: string; assignments: { subject: Ref; academic_class: Ref }[];
}
export interface AdminProfile { id: string; user: { id: string; full_name: string; email: string }; admin_id: string; phone: string; last_login: string; session_expires_at: string }

export interface ManagedUser {
  id: string; username: string; email: string; first_name: string; last_name: string; full_name: string; role: Role; status: AccountStatus;
  identifier: string; department: Ref | null; academic_class: Ref | null; course: string | null; semester: number | null; academic_year: string | null;
  designation: string | null; assignments: { subject: Ref; academic_class: Ref }[]; last_login: string | null; created_at: string; updated_at: string;
}

export interface QuestionOption { id: string; option_text: string; option_order: number; is_correct: boolean }
export interface Question {
  id: string; owner: { id: string; full_name: string }; subject: Ref; topic: string; difficulty: Difficulty; question_type: QuestionType;
  question_text: string; explanation: string | null; default_marks: number; is_active: boolean; options: QuestionOption[];
  correct_text: string | null; usage_count: number; used_in_locked_exam: boolean; created_at: string; updated_at: string;
}
export type QuestionInput = Omit<Question, "id" | "owner" | "usage_count" | "used_in_locked_exam" | "created_at" | "updated_at" | "subject"> & { subject_id: string };

export interface ExamSettings {
  shuffle_questions: boolean; shuffle_options: boolean; negative_marking: boolean; negative_mark_value: number;
  result_release: "MANUAL" | "AFTER_EVALUATION"; answer_review: "NONE" | "AFTER_PUBLICATION"; autosave_seconds: number;
  attempt_limit: number; late_submission: boolean; pass_percentage: number;
}
export interface ExamQuestionRef { question_id: string; order: number; marks: number }
export interface Examination {
  id: string; title: string; description: string; subject: Ref; classes: Ref[]; creator: { id: string; full_name: string }; department: Ref;
  exam_type: ExamType; academic_year: string; semester: number; start_at: string; end_at: string; duration_minutes: number;
  total_marks: number; question_count: number; status: ExamStatus; instructions: string; settings: ExamSettings;
  questions: ExamQuestionRef[]; assigned_count: number; started_count: number; submitted_count: number; pending_evaluation: number;
  history: { at: string; status: ExamStatus | "CREATED" | "EDITED"; actor: string; note: string }[];
  created_at: string; updated_at: string;
}
export type ExamInput = Pick<Examination, "title" | "description" | "exam_type" | "academic_year" | "semester" | "start_at" | "end_at" | "duration_minutes" | "instructions" | "settings" | "questions"> & { subject_id: string; class_ids: string[] };

export interface StudentExam {
  id: string; title: string; subject: Ref; exam_type: ExamType; start_at: string; end_at: string; duration_minutes: number; total_marks: number;
  question_count: number; status: ExamStatus; student_state: StudentExamState; classes: Ref[]; instructions: string;
  attempt: { id: string; status: AttemptStatus; started_at: string; submitted_at: string | null } | null;
}

export interface AttemptQuestion {
  id: string; order: number; question_type: QuestionType; question_text: string; marks: number;
  options: { id: string; text: string }[]; answer: { selected_option_ids: string[]; text_answer: string | null } | null; is_marked_for_review: boolean;
}
export interface Attempt {
  attempt_id: string; examination_id: string; title: string; subject: Ref; status: AttemptStatus; started_at: string; deadline_at: string; server_time: string;
  submitted_at: string | null; questions: AttemptQuestion[];
}
export interface AnswerSaveItem { question_id: string; selected_option_ids: string[]; text_answer: string | null; is_marked_for_review: boolean }
export interface AnswerSaveResponse { saved: boolean; saved_at: string; attempt_status: AttemptStatus }
export interface SubmitResponse { attempt_id: string; status: AttemptStatus; submitted_at: string; result_status: PublicationStatus }

export interface Result {
  id: string; examination: { id: string; title: string }; subject: Ref; exam_date: string; score: number | null; maximum_marks: number;
  percentage: number | null; grade: string | null; correct_count: number | null; incorrect_count: number | null; unanswered_count: number | null;
  publication_status: PublicationStatus; published_at: string | null; academic_period: string; remarks: string | null;
  topic_performance: { topic: string; percentage: number }[] | null;
  review: { question_text: string; your_answer: string; correct_answer: string; is_correct: boolean; marks: number; awarded: number }[] | null;
}

export interface PracticeQuiz {
  id: string; title: string; subject: Ref; topic: string; difficulty: Difficulty; question_count: number; estimated_minutes: number;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED"; instant_feedback: boolean; show_explanations: boolean; question_ids: string[];
  attempt_count: number; average_score: number | null; owner: { id: string; full_name: string }; updated_at: string;
}
export interface PracticeQuestion { id: string; order: number; question_type: QuestionType; question_text: string; marks: number; options: { id: string; text: string }[] }
export interface PracticeAttempt { id: string; quiz: PracticeQuiz; questions: PracticeQuestion[]; started_at: string }
export interface PracticeFeedback { question_id: string; is_correct: boolean; correct_option_ids: string[]; correct_text: string | null; explanation: string | null }
export interface PracticeSummary { score: number; total: number; correct: number; incorrect: number; unanswered: number; feedback: PracticeFeedback[] }

export interface HistoryItem { id: string; at: string; activity: "EXAMINATION" | "PRACTICE"; title: string; subject: Ref; status: string; score: string | null; link: string | null }

export interface Announcement {
  id: string; title: string; summary: string; body: string; category: "EXAMINATION" | "ACADEMIC" | "RESULTS" | "GENERAL" | "SYSTEM";
  priority: Priority; status: AnnouncementStatus; audience: "ALL" | "STUDENTS" | "FACULTY" | "CLASSES"; audience_class_ids: string[];
  visible_from: string; visible_until: string | null; published_at: string | null; author: { id: string; full_name: string; role: Role };
  attachments: { name: string; size_kb: number }[]; updated_at: string;
}
export type AnnouncementInput = Pick<Announcement, "title" | "summary" | "body" | "category" | "priority" | "audience" | "audience_class_ids" | "visible_from" | "visible_until">;

export interface Notification { id: string; type: "EXAM_SCHEDULED" | "EXAM_CHANGED" | "RESULT_PUBLISHED" | "ANNOUNCEMENT" | "ACCOUNT_NOTICE" | "SUBMISSION" | "RESULT_WORKFLOW"; title: string; body: string; created_at: string; is_read: boolean; link: string | null }

export interface Submission { id: string; student: { id: string; full_name: string; roll_number: string }; class_name: string; started_at: string | null; submitted_at: string | null; status: AttemptStatus | "NOT_STARTED"; score: number | null; needs_manual: boolean }
export interface ExamResults {
  examination_id: string; publication_status: PublicationStatus; average: number; median: number; highest: number; lowest: number; pass_percentage: number; maximum_marks: number;
  distribution: { range: string; count: number }[]; topics: { topic: string; percentage: number }[];
  students: { id: string; full_name: string; roll_number: string; class_name: string; score: number; percentage: number; grade: string; status: "PASS" | "FAIL" }[];
}

export interface AuditLog { id: string; timestamp: string; actor: { id: string; full_name: string }; actor_role: Role | "SYSTEM"; action: string; target_type: string; target_label: string; outcome: "SUCCESS" | "DENIED" | "FAILED"; ip_address: string | null; metadata: Record<string, string | number | boolean> }

export interface InstitutionSettings {
  institution_name: string; display_name: string; academic_year: string; timezone: string;
  default_duration_minutes: number; default_attempt_limit: number; default_shuffle_questions: boolean; default_negative_marking: boolean;
  default_result_release: "MANUAL" | "AFTER_EVALUATION"; default_answer_review: "NONE" | "AFTER_PUBLICATION";
  password_min_length: number; password_requires_symbol: boolean; session_access_minutes: number; session_refresh_days: number;
  notify_on_result_publish: boolean; notify_on_schedule_change: boolean; maintenance_banner_enabled: boolean; maintenance_message: string; updated_at: string;
}

export interface Point { label: string; value: number }
export interface StudentDashboard {
  profile: StudentProfile; metrics: { upcoming: number; available: number; completed: number; published_results: number };
  next_exam: StudentExam | null; upcoming: StudentExam[]; recent_results: Result[]; score_trend: Point[]; subject_performance: Point[]; announcements: Announcement[];
}
export interface StudentAnalytics { score_trend: Point[]; subject_comparison: Point[]; topic_performance: Point[]; accuracy: number; attempts: number; practice_attempts: number; average: number; strengths: string[]; improvements: string[] }
export interface FacultyDashboard { profile: FacultyProfile; metrics: { active: number; upcoming: number; submissions: number; pending_review: number }; schedule: Examination[]; recent: Examination[]; submission_trend: Point[]; class_performance: Point[] }
export interface FacultyAnalytics { score_trend: Point[]; class_comparison: Point[]; topic_performance: Point[]; participation: Point[]; overall_average: number; participation_rate: number }
export interface AdminDashboard { metrics: { students: number; active_faculty: number; active_exams: number; total_exams: number; pending_actions: number }; activity: { at: string; title: string; detail: string }[]; participation: Point[]; department_distribution: Point[]; recent_users: ManagedUser[]; recent_audit: AuditLog[]; notices: string[] }
export interface AdminResultsSummary { rows: { examination_id: string; title: string; subject: Ref; department: Ref; class_names: string[]; publication_status: PublicationStatus; average: number; pass_rate: number; candidates: number }[]; department_averages: Point[]; status_counts: Point[] }
