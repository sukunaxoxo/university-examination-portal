# System Design & Technical Design Document (SDD / TDD)
## University Examination Portal

---

## 1. High-Level Architecture

```text
+-----------------------------------+        HTTP + Cookies (JWT + CSRF)        +-----------------------------------+
|  Frontend (React + Vite :5173)    | <---------------------------------------> |  Backend (Django + DRF :8000)     |
|  - TanStack Router (file routes)  |                                           |  - CookieJWTAuthentication        |
|  - TanStack Query (cache/sync)    |                                           |  - Role & Object Permissions      |
|  - Service Layer (src/services/)  |                                           |  - ExamLifecycle & Eval Services  |
+-----------------------------------+                                           +-----------------------------------+
                 ^                                                                                |
                 | Reads at build/dev                                                             v
     +-----------+------------+                                                 +-----------------------------------+
     | university.config.json | ----------------------------------------------> |  SQLite (backend/db.sqlite3)      |
     +------------------------+     settings.UNIVERSITY_NAME + sync             |  36 relational tables             |
                                                                                +-----------------------------------+
```

---

## 2. Backend Architecture (`backend/`)

### 2.1 Settings & Configuration (`backend/config/`)
- `config/settings/base.py`: Shared configuration, `dj_database_url` parsing (`sqlite:///db.sqlite3` fallback), `UNIVERSITY_NAME` loader from `university.config.json`, DRF pagination/throttling, `SIMPLE_JWT` cookie configuration.
- `config/settings/local.py`: `DEBUG=True`, console email backend, `AUTH_COOKIE_SECURE=False`, local CORS/CSRF origins (`5173` and `8080`).
- `config/settings/production.py`: Strict production security headers, SSL/cookie flags.
- `config/urls.py`: Routes `/api/v1/` across `auth/`, `public/`, `student/`, `faculty/`, and `admin/` namespaces with a JSON 404 fallback.

### 2.2 Django Applications (`backend/apps/`)

| App | Key Models | Core Responsibilities |
| :--- | :--- | :--- |
| `common` | `InstitutionSettings` | Custom exception handler, permissions (`IsActiveUser`, `IsStudent`, `IsFaculty`, `IsAdmin`), `StandardResultsPagination`, `UTCDateTimeField`, `audit_action()`, dashboards, `sync_university_name`. |
| `accounts` | `User`, `StudentProfile`, `FacultyProfile` | Custom `AbstractBaseUser`, `CookieJWTAuthentication`, login/refresh/logout/reset/change-password views, admin user CRUD, `bootstrap_admin`, `seed_demo_data`. |
| `academics` | `Department`, `Subject`, `AcademicClass`, `ClassSubject`, `ClassEnrollment`, `FacultyAssignment` | Academic hierarchy, uniqueness validation, archive guards. |
| `question_bank` | `Question`, `QuestionOption`, `PracticeQuiz`, `PracticeQuizQuestion` | Question authoring, ownership checks, in-use guards, practice quiz builder. |
| `examinations` | `Examination`, `ExamStatusHistory`, `ExamQuestion`, `ExamAssignment` | `ExamLifecycleService`, transition matrix, `question_snapshot` freezing. |
| `attempts` | `ExamAttempt`, `AttemptAnswer`, `PracticeAttempt` | Attempt lifecycle, idempotent answer saving/submission, `EvaluationService` (`Decimal`), `auto_submit_expired`. |
| `results` | `Result` | Result records, `PublicationStatus` gating, student history & analytics, admin oversight summary. |
| `announcements` | `Announcement` | Public, faculty, and admin announcement feeds & CRUD. |
| `notifications` | `Notification` | Per-user unread/read notification feeds & mark-read actions. |
| `audit` | `AuditLog` | Append-only audit trail (`GET` list only, no update/delete routes). |

---

## 3. Authentication & Security Flow

1. Client posts credentials + `portal` (`ADMIN` / `FACULTY` / `STUDENT`) to `POST /api/v1/auth/login/`.
2. `LoginView` verifies credentials, account status (`ACTIVE`), and `user.role == portal`.
3. Server sets `HttpOnly` `access_token` and `refresh_token` cookies plus `csrftoken` cookie (`@ensure_csrf_cookie`).
4. Subsequent `GET` requests authenticate via `CookieJWTAuthentication`.
5. Subsequent `POST` / `PATCH` / `PUT` / `DELETE` requests additionally run `enforce_csrf(request)` verifying `X-CSRFToken` matches `csrftoken`.
6. On `401`, `frontend/src/lib/api/client.ts` coordinates a single-flight `POST /api/v1/auth/token/refresh/` before retrying.
7. `POST /api/v1/auth/logout/` blacklists the refresh token and clears auth cookies.

---

## 4. Key Technical Design Decisions

### 4.1 Snapshot Immutability
`ExamQuestion` stores two separate JSON fields:
- `question_snapshot`: Student-safe question stem, type, marks, and option labels (no `is_correct`).
- `answer_key`: Authoritative grading key used exclusively by `EvaluationService`.
Editing a question in `question_bank` never alters `question_snapshot` or `answer_key` of an already-attached `ExamQuestion`.

### 4.2 Decimal-Only Evaluation
`EvaluationService.evaluate_attempt()` uses `decimal.Decimal` throughout to prevent IEEE-754 floating-point drift on fractional marks and negative marking.

### 4.3 Authoritative University Name Sync
`launcher/university.config.json` is the single source of truth:
- **Backend:** `config/settings/base.py` reads `launcher/university.config.json` with `utf-8-sig` (handling Windows PowerShell BOMs) into `settings.UNIVERSITY_NAME`, and `manage.py sync_university_name` updates `InstitutionSettings.institution_name`.
- **Frontend:** `frontend/vite.config.ts` reads `../launcher/university.config.json` at dev/build time and sets `process.env.VITE_UNIVERSITY_NAME`, consumed by `frontend/src/config/appConfig.ts`.

---

## 5. Frontend Architecture (`frontend/src/`)

- **Routing (`routes/`):** TanStack Router file-based routes grouped by public (`/`, `/portals`, `/login/*`), `/admin/*`, `/faculty/*`, and `/student/*`.
- **Services (`services/`):** Typed service modules (`authService`, `adminService`, `facultyService`, `studentService`) switching cleanly between live API (`lib/api/client.ts`) and mock data (`mocks/data.ts`) via `VITE_USE_MOCK_DATA`.
- **Hooks (`hooks/`):** TanStack Query hooks (`useSession`, role-specific query/mutation hooks) handling caching and invalidation.
- **UI Components (`components/`):** `PortalShell`, `PublicLayout`, `LoginForm`, `ExamBuilder`, `QuestionForm`, `UserList`, and Radix-based primitives in `components/ui/`.
