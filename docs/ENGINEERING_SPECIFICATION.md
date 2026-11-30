# Exhaustive Engineering Specification Sheet
## University Examination Portal

---

## 1. System Overview & Technology Stack

The **University Examination Portal** is a full-stack web application for institutional academic management, question-bank authoring, scheduled online examinations, automated/manual evaluation, result publication, self-practice quizzes, announcements, notifications, and append-only audit logging.

| Layer | Technology | Version / Notes |
| :--- | :--- | :--- |
| **Backend Framework** | Python + Django + Django REST Framework | Django `5.0.6`, DRF `3.15.2` |
| **Authentication** | `djangorestframework-simplejwt` | `5.3.1`, `HttpOnly` cookie JWT + token blacklist + CSRF |
| **Database** | SQLite (`backend/db.sqlite3`) | `dj-database-url` (`sqlite:///db.sqlite3` default; PostgreSQL-ready via `DATABASE_URL`) |
| **Frontend Framework** | React + TypeScript + Vite | React `19`, Vite `8.1.7`, TanStack Router + TanStack Query, Tailwind CSS v4, Radix UI |
| **Testing** | `pytest` + `pytest-django` + `hypothesis` + `vitest` | 97 backend tests (including 14 property-based invariants) |
| **Windows Automation** | PowerShell + Batch (`start.bat`, `launcher/start.ps1`, `launcher/stop.ps1`) | UAC elevation, `winget` dependency management, tracked PID lifecycle, SQLite backups |

---

## 2. Repository & Runtime Layout

```text
University-Examination-Portal/
├── start.bat                       # Double-click entry point; triggers UAC elevation -> launcher/start.ps1
├── launcher/
│   ├── start.ps1                   # Setup, dependency check, university config, server startup & dashboard
│   ├── stop.ps1                    # Stops only tracked backend/frontend/launcher PID trees
│   └── university.config.json      # Authoritative university name (created on first launch, gitignored)
├── docs/
│   ├── ENGINEERING_SPECIFICATION.md  # This master engineering specification sheet
│   ├── SRS.md                      # Software Requirements Specification
│   ├── SDD_TDD.md                  # System & Technical Design Document
│   ├── UIRD.md                     # User Interface Requirements & Design
│   ├── QDD.md                      # Quality & Testing Design Document
│   ├── SETUP_GUIDE.md              # Setup & troubleshooting guide
│   └── USAGE_GUIDE.md              # Role-by-role usage instructions
├── screenshots/                    # 35 captured portal UI screenshots
├── .vscode/tasks.json              # Optional IDE tasks to run servers in separate IDE terminal tabs
├── backend/
│   ├── manage.py
│   ├── requirements.txt
│   ├── .env / .env.example
│   ├── db.sqlite3                  # Active 36-table SQLite database (gitignored)
│   ├── .venv/                      # Python virtual environment (gitignored)
│   ├── config/                     # settings/{base,local,production}.py, urls.py, asgi.py, wsgi.py
│   ├── apps/                       # 10 Django applications
│   └── tests/                      # Integration & Hypothesis property-based test suite
├── frontend/
│   ├── package.json / package-lock.json
│   ├── .env / .env.example
│   ├── vite.config.ts              # Injects VITE_UNIVERSITY_NAME from launcher/university.config.json
│   └── src/                        # components/, config/, hooks/, lib/, mocks/, routes/, services/, types/
├── database/backups/               # Timestamped SQLite backups (gitignored)
├── logs/                           # launcher.log, backend.log, frontend.log, startup-errors.log (gitignored)
└── .runtime/                       # Tracked PIDs, dependency SHA-256 hashes, seeded.flag (gitignored)
```

---

## 3. Configuration & Authoritative University Name Flow

### 3.1 Environment Files
- **`backend/.env`** (auto-created from `backend/.env.example` by `start.ps1` with a generated random `DJANGO_SECRET_KEY`):
  - `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, `FRONTEND_BASE_URL`, `TIME_ZONE`, `JWT_ACCESS_TOKEN_MINUTES`, `JWT_REFRESH_TOKEN_DAYS`, `PASSWORD_RESET_TIMEOUT_SECONDS`, `SECURE_SSL_REDIRECT`, `COOKIE_SECURE`, `COOKIE_SAMESITE`, `EMAIL_BACKEND`, `DEFAULT_FROM_EMAIL`.
- **`frontend/.env`** (auto-created by `start.ps1` if missing):
  - `VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1`
  - `VITE_USE_MOCK_DATA=false`
  - `VITE_APP_NAME=University Examination Portal`
  - `VITE_DEFAULT_TIMEZONE=Asia/Kolkata`

### 3.2 Authoritative University Name (`launcher/university.config.json`)
1. On first launch, `launcher/start.ps1` prompts `Enter your university name:` and writes `{"university_name": "<Name>"}` to `launcher/university.config.json`.
2. **Backend:** `backend/config/settings/base.py` reads `launcher/university.config.json` (with `utf-8-sig` to handle Windows PowerShell BOMs) into `settings.UNIVERSITY_NAME`. `manage.py sync_university_name` updates `InstitutionSettings.institution_name` in `db.sqlite3`.
3. **Frontend:** `frontend/vite.config.ts` reads `../launcher/university.config.json` (stripping any BOM) and sets `process.env.VITE_UNIVERSITY_NAME`. `frontend/src/config/appConfig.ts` derives `institution.name` and `institution.shortName` dynamically for all layouts, login pages, dashboards, and reports.

---

## 4. Automated Launcher & Operations Architecture

### 4.1 Startup Sequence (`start.bat` -> `launcher/start.ps1`)
1. **UAC Elevation (`start.bat` / `start.ps1`):** Checks Administrator role; if unprivileged, explains why elevation is required and prompts for UAC relaunch (`-Elevated` flag prevents infinite elevation loops).
2. **Single-Instance Lock:** Checks `.runtime/launcher.pid` to prevent duplicate launcher instances.
3. **Dependency Verification & Auto-Install (`Ensure-Dependencies`):**
   - Verifies Python `>= 3.10`, `pip`, Node.js `>= 18`, `npm`, and optional `DB Browser for SQLite`.
   - Installs missing tools via `winget` (`--disable-interactivity`, 120s timeout) and refreshes `PATH`.
4. **Idempotent Project Setup (`Initialize-Project`):**
   - Creates `backend/.env` and `frontend/.env` if absent.
   - Creates `backend/.venv` if missing; installs `requirements.txt` only when `.venv` is new or `requirements.txt` SHA-256 changes (`.runtime/requirements.sha256`).
   - Runs `npm ci` in `frontend/` only when `node_modules` is missing or `package-lock.json` SHA-256 changes (`.runtime/package-lock.sha256`).
   - Runs `manage.py migrate --noinput` without ever deleting or resetting an existing `db.sqlite3`.
5. **University Config & First-Launch Seeding:**
   - Calls `Ensure-UniversityName` (asks only if `launcher/university.config.json` is absent/empty).
   - Calls `Ensure-InitialDemoData`: checks `.runtime/seeded.flag`; only on first launch asks `Seed demo/mock data? (Y/N)`, runs `manage.py seed_demo_data` + `sync_university_name` if `Y`, and writes `.runtime/seeded.flag` either way so it never prompts again.
6. **Server Startup & Health Check (`Start-PortalServers`):**
   - Checks ports `8000` and `5173` are free (aborts cleanly if occupied by an unrelated process).
   - Starts Django (`manage.py runserver 127.0.0.1:8000 --noreload`) and Vite (`npx vite --host 127.0.0.1 --port 5173 --strictPort`) hidden in the background, logging to `logs/backend.log`, `.runtime/backend.stderr.log`, `logs/frontend.log`, and `.runtime/frontend.stderr.log`, and recording PIDs in `.runtime/backend.pid` and `.runtime/frontend.pid`.
   - Polls TCP ports `8000` and `5173` via `Wait-PortReady` (`500ms` connect timeout), then opens `http://127.0.0.1:5173` in the default browser and `backend/db.sqlite3` in DB Browser (if installed).

### 4.2 Terminal Dashboard & Shutdown (`launcher/stop.ps1`)
- **`D`**: Opens `backend/db.sqlite3` in DB Browser for SQLite.
- **`L`**: Tails `logs/launcher.log`, `logs/backend.log`, `.runtime/backend.stderr.log`, and `logs/frontend.log`.
- **`B`**: Copies `backend/db.sqlite3` to `database/backups/db_backup_YYYYMMdd_HHmmss.sqlite3`.
- **`R`**: Stops tracked server PID trees and restarts both servers.
- **`Q` / `launcher/stop.ps1`**: Recursively stops only the tracked PID trees (`backend.pid`, `frontend.pid`, `launcher.pid` excluding current `$PID`) and removes `.pid` files.

---

## 5. Security, Authentication & Error Handling

### 5.1 Cookie-JWT + CSRF
- `POST /api/v1/auth/login/` sets `HttpOnly`, `SameSite=Lax` cookies (`access_token`, `refresh_token`) and `csrftoken` (`@ensure_csrf_cookie`).
- `CookieJWTAuthentication` authenticates requests from the `access_token` cookie and calls `enforce_csrf(request)` on unsafe HTTP methods (`POST`, `PUT`, `PATCH`, `DELETE`).
- `POST /api/v1/auth/token/refresh/` rotates refresh tokens (`BLACKLIST_AFTER_ROTATION=True`).
- `POST /api/v1/auth/logout/` blacklists the refresh token and deletes auth cookies.
- Throttling: `login` scope = `5/min`, `forgot` scope = `3/min`.

### 5.2 Standard Error Envelope (`apps/common/exceptions.py`)
All API errors (including 404 fallback in `config/urls.py`) return:
```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable description.",
    "details": {},
    "request_id": "uuid-v4"
  }
}
```
Domain error codes include: `INVALID_TRANSITION`, `IN_USE`, `QUESTION_IN_USE`, `EXAM_LOCKED`, `RESULTS_NOT_READY`, `ATTEMPT_CLOSED`, `ATTEMPT_LIMIT_REACHED`, `EXAM_NOT_AVAILABLE`, `CONFLICT`, `PORTAL_ROLE_MISMATCH`, `INVALID_CREDENTIALS`, `ACCOUNT_STATUS` (`ACCOUNT_PENDING` / `ACCOUNT_SUSPENDED`), `TOKEN_EXPIRED`, `TOKEN_INVALID`, `RATE_LIMITED`, `NOT_FOUND`.

### 5.3 Audit Redaction (`apps/common/audit.py`)
`audit_action()` records `actor`, `actor_role`, `action`, `target_type`, `target_id`, `target_label`, `outcome`, `ip_address`, and `metadata`, stripping sensitive keys (`password`, `token`, `secret`, `refresh`, `access`, etc.) before persisting to `AuditLog`.

---

## 6. Database Schema & Django Applications (`backend/apps/`)

| App | Models | Key Constraints & Behavior |
| :--- | :--- | :--- |
| `accounts` | `User`, `StudentProfile`, `FacultyProfile` | `AUTH_USER_MODEL = "accounts.User"`, `role` (`STUDENT`/`FACULTY`/`ADMIN`), `status` (`ACTIVE`/`PENDING`/`SUSPENDED`) |
| `academics` | `Department`, `Subject`, `AcademicClass`, `ClassSubject`, `ClassEnrollment`, `FacultyAssignment` | Unique `(department, name, academic_year)` on `AcademicClass`; archive/delete guards |
| `question_bank` | `Question`, `QuestionOption`, `PracticeQuiz`, `PracticeQuizQuestion` | 4 question types; in-use guard prevents destructive edit/delete when attached to exams |
| `examinations` | `Examination`, `ExamStatusHistory`, `ExamQuestion`, `ExamAssignment` | Transition matrix; immutable `question_snapshot` + separate `answer_key` |
| `attempts` | `ExamAttempt`, `AttemptAnswer`, `PracticeAttempt` | Idempotent answer upsert & submission; auto-submit on expiry |
| `results` | `Result` | `PublicationStatus` (`PENDING`/`PUBLISHED`); hidden from students until `PUBLISHED` |
| `announcements` | `Announcement` | Public, faculty, and admin feeds; publish/archive actions |
| `notifications` | `Notification` | Per-user notifications; validated relative/HTTP(S) links (`is_safe_notification_link`) |
| `audit` | `AuditLog` | Append-only (`GET /api/v1/admin/audit-logs/` list-only, no detail/mutation routes) |
| `common` | `InstitutionSettings` | Singleton (`pk=1`) storing institutional & examination defaults |

---

## 7. Complete REST API Surface (`/api/v1/`)

### 7.1 Auth & Public
- `POST /api/v1/auth/login/`
- `POST /api/v1/auth/logout/`
- `POST /api/v1/auth/token/refresh/`
- `GET /api/v1/auth/me/`
- `POST /api/v1/auth/password/forgot/`
- `POST /api/v1/auth/password/reset/`
- `POST /api/v1/auth/password/change/`
- `GET /api/v1/public/institution/`, `GET /api/v1/public/announcements/`, `GET /api/v1/public/announcements/{id}/`

### 7.2 Student (`/api/v1/student/`)
- `GET|PATCH /student/profile/`
- `GET /student/dashboard/`, `GET /student/subjects/`
- `GET /student/examinations/`, `GET /student/examinations/{id}/`, `POST /student/examinations/{id}/start/`
- `GET /student/attempts/{id}/`, `PATCH /student/attempts/{id}/answers/`, `POST /student/attempts/{id}/submit/`
- `GET /student/practice/`, `GET /student/practice/{id}/`, `POST /student/practice/{id}/start/`
- `PATCH /student/practice-attempts/{id}/answers/`, `POST /student/practice-attempts/{id}/submit/`
- `GET /student/results/`, `GET /student/results/{id}/`, `GET /student/history/`, `GET /student/analytics/`
- `GET /student/notifications/`, `POST /student/notifications/{id}/read/`, `POST /student/notifications/read-all/`

### 7.3 Faculty (`/api/v1/faculty/`)
- `GET|PATCH /faculty/profile/`
- `GET /faculty/dashboard/`, `GET /faculty/subjects/`, `GET /faculty/classes/`, `GET /faculty/analytics/`
- `GET|POST /faculty/questions/`, `GET|PATCH|DELETE /faculty/questions/{id}/`
- `GET|POST /faculty/examinations/`, `GET|PATCH|DELETE /faculty/examinations/{id}/`
- `POST /faculty/examinations/{id}/schedule/`, `publish/`, `cancel/`, `evaluate/`, `results/publish/`
- `GET /faculty/examinations/{id}/submissions/`, `GET /faculty/examinations/{id}/results/`
- `GET|POST /faculty/quizzes/`, `GET|PATCH|DELETE /faculty/quizzes/{id}/`
- `GET|POST /faculty/announcements/`, `GET|PATCH|DELETE /faculty/announcements/{id}/`
- `GET /faculty/notifications/`, `POST /faculty/notifications/{id}/read/`, `POST /faculty/notifications/read-all/`

### 7.4 Administrator (`/api/v1/admin/`)
- `GET /admin/dashboard/`, `GET|PATCH /admin/settings/`
- `GET|POST /admin/users/`, `GET|PATCH|DELETE /admin/users/{id}/`, `POST /admin/users/{id}/activate/`, `deactivate/`
- `GET /admin/students/`, `GET /admin/faculty/`
- `GET|POST /admin/departments/`, `classes/`, `subjects/` (+ detail & `archive/`)
- `POST /admin/assignments/students/`
- `GET /admin/examinations/`, `GET /admin/examinations/{id}/`, `POST /admin/examinations/{id}/cancel/`
- `GET /admin/results/`, `GET /admin/audit-logs/`
- `GET|POST /admin/announcements/`, `GET|PATCH|DELETE /admin/announcements/{id}/`, `publish/`, `archive/`
- `GET /admin/notifications/`, `POST /admin/notifications/{id}/read/`, `POST /admin/notifications/read-all/`

---

## 8. Examination Lifecycle, Evaluation & Grading Rules

### 8.1 Allowed Status Transitions (`examinations/services.py`)
```text
DRAFT ──────► SCHEDULED ──────► LIVE ──────► COMPLETED ──────► EVALUATED ──────► PUBLISHED
  │               │              │
  └───────────────┴──────────────┴──────────► CANCELLED
```
- Attaching/locking questions freezes `ExamQuestion.question_snapshot` (student-safe: no `is_correct`, `correct_text`, or `explanation`) and `ExamQuestion.answer_key`.

### 8.2 Scoring & Grading (`attempts/services.py`, `common/utils.py`)
- `EvaluationService.evaluate_attempt()` computes all marks exclusively with `decimal.Decimal`.
- `grade_for_percentage(pct)` mapping:
  - `>= 90`: `O`
  - `>= 80`: `A+`
  - `>= 70`: `A`
  - `>= 60`: `B+`
  - `>= 50`: `B`
  - `>= 40`: `C`
  - `< 40`: `F`

---

## 9. End-to-End User Workflows

1. **First-Time Operator Setup:** Double-click `start.bat` -> accept UAC -> dependencies verified/installed -> venv/npm/migrate run -> enter university name -> choose `Y` to seed demo data -> browser opens `http://127.0.0.1:5173` and DB Browser opens `backend/db.sqlite3`.
2. **Administrator Flow:** Sign in at `/login/admin` (`admin.demo` / `Demo@2026`) -> review KPIs & audit stream on `/admin/dashboard` -> configure departments, classes, subjects, users, and `InstitutionSettings` -> monitor exams, results, and audit logs.
3. **Faculty Flow:** Sign in at `/login/faculty` (`faculty.demo` / `Demo@2026`) -> create subject questions -> assemble examination & schedule -> publish (`SCHEDULED -> LIVE`) -> monitor submissions -> evaluate (`COMPLETED -> EVALUATED`) & publish results (`EVALUATED -> PUBLISHED`).
4. **Student Flow:** Sign in at `/login/student` (`student.demo` / `Demo@2026`) -> view live exam countdown on `/student/dashboard` -> read instructions & start attempt -> auto-save answers -> submit before window closes -> view published result & performance analytics, or practice via `/student/practice`.

---

## 10. Quality & Verification Baseline

- **Backend Test Suite:** `pytest -q` — **97 passed, 0 failed**, covering unit tests, RBAC/IDOR security sweeps, and **14 Hypothesis property-based invariants** (Properties 1–14).
- **Django Checks:** `manage.py check` (0 issues) and `manage.py makemigrations --check --dry-run` (`No changes detected`).
- **Frontend Build:** `npm run build` in `frontend/` compiles client and SSR bundles with 0 errors.
