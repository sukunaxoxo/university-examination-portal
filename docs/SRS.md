# Software Requirements Specification (SRS)
## University Examination Portal

---

## 1. Purpose & Scope

The **University Examination Portal** is a role-based web application for managing academic structure, question banks, scheduled online examinations, automated and manual evaluation, result publication, practice quizzes, institutional announcements, notifications, and audit logging.

It consists of:
- **Backend API:** Django 5 + Django REST Framework (DRF) serving `/api/v1/` over Cookie-based JWT authentication with CSRF protection.
- **Database:** SQLite (`backend/db.sqlite3`) for local/institutional deployment, configurable via `DATABASE_URL`.
- **Frontend SPA/SSR:** React 19 + TypeScript + TanStack Router + TanStack Query + Tailwind CSS.

---

## 2. User Roles & Access Control Matrix

| Role | Portal Route | Primary Responsibilities |
| :--- | :--- | :--- |
| **Administrator (`ADMIN`)** | `/admin/*` | Manage users (`STUDENT`, `FACULTY`, `ADMIN`), departments, academic classes, subjects, class enrollments, faculty assignments, exam oversight, result publication oversight, institutional announcements, audit log review, and `InstitutionSettings`. |
| **Faculty (`FACULTY`)** | `/faculty/*` | Author and maintain subject question banks, build/schedule/publish/evaluate examinations, create practice quizzes, review student submissions, publish announcements, and view subject analytics. |
| **Student (`STUDENT`)** | `/student/*` | Sit live examinations within scheduled windows, save answers in progress, submit attempts, take practice quizzes, view published results, track exam history & performance analytics, and read notifications/announcements. |

### Access Rules
1. **Portal-Role Enforcement:** Logging in via a portal that does not match the user's `role` is rejected with `403 PORTAL_ROLE_MISMATCH`.
2. **Account Status Enforcement:** Only `ACTIVE` accounts may authenticate; `PENDING` (`ACCOUNT_PENDING`) and `SUSPENDED` (`ACCOUNT_SUSPENDED`) accounts are blocked.
3. **Cross-Role Isolation:** Every `/api/v1/admin/*`, `/api/v1/faculty/*`, and `/api/v1/student/*` endpoint enforces role permissions (`IsAdmin`, `IsFaculty`, `IsStudent`, `IsActiveUser`).

---

## 3. Functional Requirements

### FR-1: Authentication & Session Management
- Cookie-based JWT (`access_token`, `refresh_token`) stored in `HttpOnly` cookies (`SameSite=Lax`).
- CSRF enforcement (`csrftoken` cookie + `X-CSRFToken` header) on state-changing authenticated requests.
- Token refresh rotation with refresh token blacklisting on logout (`POST /api/v1/auth/logout/`).
- Password reset flow (`POST /api/v1/auth/forgot-password/`, `POST /api/v1/auth/reset-password/`) and authenticated password change (`POST /api/v1/auth/change-password/`).
- Rate limiting on login (`5/min`) and password reset (`3/min`).

### FR-2: Academic Structure (`academics`)
- **Departments:** Unique code and name; archive/delete guards when referenced by active classes or subjects.
- **Classes (`AcademicClass`):** Unique `(department, name, academic_year)` enforced at validation level.
- **Subjects:** Linked to department and assigned to classes (`ClassSubject`) and faculty (`FacultyAssignment`).
- **Enrollments (`ClassEnrollment`):** Links students to academic classes.

### FR-3: Question Bank & Practice Quizzes (`question_bank`)
- Supports 4 question types: Single Choice (`MCQ_SINGLE`), Multiple Choice (`MCQ_MULTIPLE`), True/False (`TRUE_FALSE`), and Short/Descriptive (`SHORT_ANSWER` / `DESCRIPTIVE`).
- Questions in active/scheduled examinations are protected by an in-use guard against destructive modification or deletion.
- Faculty can bundle questions into `PracticeQuiz` sets for student self-practice.

### FR-4: Examination Lifecycle (`examinations`)
- Status transitions managed by `ExamLifecycleService`: `DRAFT` -> `SCHEDULED` -> `LIVE` -> `COMPLETED` -> `EVALUATED` -> `PUBLISHED` (plus `ARCHIVED` / `CANCELLED` transitions).
- **Snapshot Immutability:** When questions are attached to an examination (`ExamQuestion`), a student-safe `question_snapshot` (excluding `is_correct` and `answer_key`) is frozen so edits to the original bank question do not mutate an active or completed exam.
- **Status History:** Every transition records an `ExamStatusHistory` entry.

### FR-5: Exam Attempt Engine (`attempts`)
- Students can start an attempt only when the exam is `LIVE`, within `[start_time, end_time]`, for an assigned class, and within `attempt_limit`.
- Answers are saved idempotently (`AttemptAnswer`) without creating duplicate answer rows.
- Submission is idempotent (`submit` returns consistent state without double-scoring).
- Expired in-progress attempts are auto-submitted via `auto_submit_expired` management command or on access.
- **Security Invariant:** Correct answers (`is_correct`, `correct_option_ids`, `answer_key`) are never serialized to students during an active attempt.

### FR-6: Evaluation & Results (`attempts`, `results`)
- Objective questions are evaluated using `Decimal`-only arithmetic (`EvaluationService.evaluate_attempt()`).
- Grades are computed deterministically via `grade_for_percentage()`.
- `StudentResultSerializer` hides scores/grades until `Result` publication status is `PUBLISHED`.

### FR-7: Announcements, Notifications & Audit (`announcements`, `notifications`, `audit`)
- Institutional and class-targeted announcements with priority levels.
- Per-user notifications triggered on exam schedule changes and result publication (governed by `InstitutionSettings` flags).
- Append-only `AuditLog` recording actor, action, target, outcome, IP, and metadata with automatic redaction of sensitive keys (`password`, `token`, `secret`, etc.).

### FR-8: Institution Configuration
- Authoritative university name stored in `launcher/university.config.json`, read by both Django (`settings.UNIVERSITY_NAME`) and Vite (`VITE_UNIVERSITY_NAME`), and synced to `InstitutionSettings`.

---

## 4. Non-Functional Requirements

- **Security:** `HttpOnly` JWT cookies, CSRF validation, strict cross-role authorization, secret redaction in audit logs, and `DEBUG=False` guard on `seed_demo_data`.
- **Precision:** Exact `Decimal` arithmetic for all mark calculations.
- **Observability:** Timestamped logs in `logs/launcher.log`, `logs/backend.log`, `logs/frontend.log`, and `logs/startup-errors.log`.
- **Data Safety:** Non-destructive migrations and timestamped SQLite backups in `database/backups/`.
