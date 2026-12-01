# University Examination Portal

A full-stack, role-based university examination management system built with **Django 5 + Django REST Framework** (backend), **SQLite** (local database), and **React 19 + TypeScript + Vite + TanStack Router** (frontend).

---

## Key Features

### Role-Based Portals & Security
- **Three Isolated Portals:** Separate sign-in and workspace routes for **Students** (`/student/*`), **Faculty** (`/faculty/*`), and **Administrators** (`/admin/*`) with strict portal-role enforcement (`PORTAL_ROLE_MISMATCH` on cross-portal login).
- **Cookie-Based JWT + CSRF:** Access and refresh tokens are stored in `HttpOnly` cookies (`SameSite=Lax`) with `X-CSRFToken` validation on state-changing requests, token rotation, and refresh blacklisting on logout.
- **Append-Only Audit Trail:** Sensitive actions are logged to `AuditLog` with automatic redaction of secret fields (`password`, `token`, etc.).

### Academic & Examination Workflows
- **Administrator Portal:** Manage users (`STUDENT`, `FACULTY`, `ADMIN`), departments, classes, subjects, enrollments, faculty assignments, exam/result oversight, institutional announcements, system settings, and audit logs.
- **Faculty Portal:** Build subject question banks (`MCQ_SINGLE`, `MCQ_MULTIPLE`, `TRUE_FALSE`, `SHORT_ANSWER`), configure and schedule exams, lock immutable question snapshots on attachment, review submissions, run `Decimal`-exact evaluation, publish results, and create practice quizzes.
- **Student Portal:** Sit live examinations with countdown timers, idempotent answer auto-saving, idempotent submission, automatic expiry handling, self-paced practice quizzes, published results, exam history, and performance analytics.

### Dynamic University Branding
- A single authoritative configuration file (`launcher/university.config.json`) drives the institution name across both **Django** (`settings.UNIVERSITY_NAME` + `InstitutionSettings`) and the **React frontend** (`vite.config.ts` -> `appConfig.ts`).

---

## Screenshots

| Portal Selector | Administrator Sign-In |
| :---: | :---: |
| ![Portal Selector](screenshots/01_home.png) | ![Administrator Sign-In](screenshots/02a_login_admin.png) |

| Administrator Dashboard | Faculty Dashboard |
| :---: | :---: |
| ![Administrator Dashboard](screenshots/03_admin_dashboard.png) | ![Faculty Dashboard](screenshots/14_faculty_dashboard.png) |

| Student Dashboard | Available Examinations |
| :---: | :---: |
| ![Student Dashboard](screenshots/21_student_dashboard.png) | ![Available Examinations](screenshots/22_student_exams.png) |

### Current local preview

![University portal local homepage](screenshots/local-homepage.png)

Captured with the frontend's mock-data mode enabled; backend authentication and exam workflows were not represented by this preview.

---

## Documentation (`docs/`)

| Document | Contents |
| :--- | :--- |
| [Master Engineering Specification](docs/ENGINEERING_SPECIFICATION.md) | Exhaustive end-to-end engineering spec (architecture, DB, API, launcher, workflows, security) |
| [Software Requirements Specification (SRS)](docs/SRS.md) | Functional & non-functional requirements, RBAC matrix, exam lifecycle & scoring rules |
| [System & Technical Design Document (SDD / TDD)](docs/SDD_TDD.md) | Architecture, Django app breakdown, auth/CSRF flow, snapshot immutability, Decimal evaluation |
| [User Interface Requirements & Design (UIRD)](docs/UIRD.md) | Design system, role color coding, portal layouts & screens with screenshots |
| [Quality & Testing Design Document (QDD)](docs/QDD.md) | Test strategy, 97-test suite inventory, 14 Hypothesis property invariants |
| [Setup Guide](docs/SETUP_GUIDE.md) | Automated Windows launcher, manual setup, university name config & troubleshooting |
| [Usage Guide](docs/USAGE_GUIDE.md) | Terminal dashboard commands, demo credentials & step-by-step role workflows |

---

## Project Structure

```text
University-Examination-Portal/
├── start.bat               # Double-click to launch start.ps1 with UAC Admin privileges
├── launcher/
│   ├── start.ps1           # Automated dependency check, setup, config & server launcher
│   ├── stop.ps1            # Stops only the project's tracked server processes
│   └── university.config.json  # Authoritative university name (created on first launch, gitignored)
├── docs/                   # SRS, SDD/TDD, UIRD, QDD, Setup & Usage documentation
├── screenshots/            # Portal UI screenshots
├── .vscode/tasks.json      # Optional IDE tasks to open servers in separate IDE terminal tabs
├── .gitignore
├── README.md
├── backend/                # Django 5 + DRF REST API
│   ├── manage.py
│   ├── requirements.txt
│   ├── .env.example
│   ├── README.md
│   ├── config/             # Settings (base, local, production), URL routing, ASGI/WSGI
│   ├── apps/               # accounts, academics, question_bank, examinations, attempts,
│   │                       # results, announcements, notifications, audit, common
│   ├── tests/              # Integration & Hypothesis property-based tests
│   └── db.sqlite3          # Active SQLite database (local, gitignored)
├── frontend/               # React 19 + TypeScript + Vite + TanStack Router
│   ├── package.json
│   ├── package-lock.json
│   ├── .env.example
│   ├── README.md
│   ├── public/
│   └── src/
├── database/
│   └── backups/            # Timestamped SQLite backups (gitignored)
├── logs/                   # launcher.log, backend.log, frontend.log, startup-errors.log (gitignored)
└── .runtime/               # Tracked PIDs, seed flag & dependency hashes (gitignored)
```

---

## Quick Start (Windows Automated Launcher)

1. Double-click **`start.bat`** in the project root folder (or run `.\launcher\start.ps1` in PowerShell).
2. Accept the **Windows UAC** Administrator prompt.
3. The launcher automatically:
   - Checks (and installs via `winget` if missing) **Python 3.10+**, **pip**, **Node.js 18+**, **npm**, and optional **DB Browser for SQLite**.
   - Creates `backend/.venv`, installs Python & npm dependencies (skipping reinstalls on subsequent runs when lockfiles haven't changed), creates `.env` files if missing, and runs Django migrations without resetting existing data.
4. On **first launch only**:
   - Prompts `Enter your university name:` and saves it to `launcher/university.config.json`.
   - Prompts whether to seed initial demo/mock data into SQLite (`Y/N`).
5. Starts **Backend (`http://127.0.0.1:8000`)** and **Frontend (`http://127.0.0.1:5173`)** in the background, opens the portal in your default browser, and opens `backend/db.sqlite3` in DB Browser (if installed).

### Terminal Dashboard Controls
- **`D`** — Open `backend/db.sqlite3` in DB Browser for SQLite
- **`L`** — View recent `launcher.log`, `backend.log`, and `frontend.log` entries
- **`B`** — Create a timestamped SQLite backup in `database/backups/`
- **`R`** — Restart the project's tracked Backend and Frontend servers
- **`Q`** — Stop tracked servers and exit cleanly (or run `.\launcher\stop.ps1` anytime)

---

## Manual Setup & Verification

See [backend/README.md](backend/README.md) and [frontend/README.md](frontend/README.md) for component-level details.

```powershell
# Backend checks & tests (97 tests)
cd backend
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run
.\.venv\Scripts\pytest.exe -q

# Frontend production build
cd ..\frontend
npm run build
```

---

## Demo Credentials (If Seeded on First Launch)

| Role | Portal URL | Username | Password |
| :--- | :--- | :--- | :--- |
| Administrator | `/login/admin` | `admin.demo` | `Demo@2026` |
| Faculty | `/login/faculty` | `faculty.demo` | `Demo@2026` |
| Student | `/login/student` | `student.demo` | `Demo@2026` |
