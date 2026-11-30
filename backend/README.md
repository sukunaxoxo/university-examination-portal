# University Exam Portal — Backend

Django REST Framework backend for the University Examination Portal.

## Technology Stack

- **Python** 3.12+
- **Django** 5.0
- **Django REST Framework** 3.15
- **djangorestframework-simplejwt** 5.3 (JWT + cookie auth)
- **PostgreSQL** via Supabase (or SQLite for local dev)
- **pytest** + **pytest-django** test suite with ≥ 80% coverage target

---

## Local Development Setup

### 1. Prerequisites

- Python 3.12 or later
- `pip` (or a virtual-environment manager such as `venv` / `pyenv`)
- PostgreSQL client libraries (only needed for `psycopg2-binary` — usually auto-installed)

### 2. Create and activate a virtual environment

```bash
cd backend/
python -m venv .venv
# Windows (PowerShell)
.venv\Scripts\Activate.ps1
# macOS / Linux
source .venv/bin/activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure the environment

```bash
cp .env.example .env
# Edit .env and set at least DJANGO_SECRET_KEY.
# For quick start the default SQLite DATABASE_URL works as-is.
```

The minimum `.env` for local development:

```
DJANGO_SECRET_KEY=any-long-random-string
DJANGO_DEBUG=True
DATABASE_URL=sqlite:///db.sqlite3
```

### 5. Run database migrations

```bash
python manage.py migrate
```

This runs against `config.settings.local` by default. To use a different settings
module pass `--settings config.settings.production` explicitly.

### 6. Bootstrap the first Admin account

```bash
python manage.py bootstrap_admin
```

The command prompts interactively for a username, email, and password.
No credentials are stored in environment variables or command-line arguments.

### 7. (Optional) Load demo / seed data

```bash
python manage.py seed_demo_data
```

> **Warning:** This command will only run when `DEBUG=True`. It is designed for
> development and testing only and must never be executed in production.
>
> It creates fictional demo data: departments, classes, subjects, 3 student
> accounts, 2 faculty accounts, 10 questions, 2 examinations, and announcements.
> The command is **idempotent** — re-running it will not create duplicates.

### 8. Start the development server

```bash
python manage.py runserver
```

The API is available at `http://127.0.0.1:8000/api/v1/`.

---

## Running Tests

```bash
# Full test suite with coverage report
pytest --cov=apps --cov-report=term-missing

# Single test file
pytest tests/test_auth.py -v

# Property-based tests only
pytest -k "property" -v
```

Coverage target: **≥ 80% line coverage** across `apps/`.

---

## Project Structure

```
backend/
├── manage.py
├── requirements.txt
├── .env.example
├── README.md
├── config/
│   ├── __init__.py
│   ├── settings/
│   │   ├── base.py          # shared settings (all environments)
│   │   ├── local.py         # DEBUG=True, console email, lax cookies
│   │   └── production.py    # DEBUG=False, HTTPS, secure cookies
│   ├── urls.py              # top-level URL routing → /api/v1/
│   ├── asgi.py
│   └── wsgi.py
└── apps/
    ├── accounts/            # CustomUser, StudentProfile, FacultyProfile, auth views
    ├── academics/           # Department, AcademicClass, Subject, ClassEnrollment, FacultyAssignment
    ├── question_bank/       # Question, QuestionOption, PracticeQuiz
    ├── examinations/        # Examination, ExamQuestion, ExamAssignment, lifecycle service
    ├── attempts/            # ExamAttempt, AttemptAnswer, PracticeAttempt
    ├── results/             # Result, EvaluationService
    ├── announcements/       # Announcement
    ├── notifications/       # Notification
    ├── audit/               # AuditLog (append-only)
    └── common/              # Pagination, error envelope, permission classes
```

---

## Environment Variables Reference

| Variable | Default | Description |
|---|---|---|
| `DJANGO_SECRET_KEY` | *(required)* | Django secret key — must be long and random |
| `DJANGO_DEBUG` | `False` | Enable debug mode (never `True` in production) |
| `DJANGO_ALLOWED_HOSTS` | `127.0.0.1,localhost` | Comma-separated allowed host names |
| `DATABASE_URL` | `sqlite:///db.sqlite3` | SQLAlchemy-style database URL |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173,...` | Allowed browser origins for CORS |
| `CSRF_TRUSTED_ORIGINS` | `http://localhost:5173,...` | Origins trusted for CSRF validation |
| `FRONTEND_BASE_URL` | `http://localhost:5173` | Base URL used in email links |
| `TIME_ZONE` | `Asia/Kolkata` | Default timezone (UTC for storage) |
| `JWT_ACCESS_TOKEN_MINUTES` | `10` | Lifetime of the JWT access token |
| `JWT_REFRESH_TOKEN_DAYS` | `7` | Lifetime of the JWT refresh token |
| `PASSWORD_RESET_TIMEOUT_SECONDS` | `3600` | Password-reset link lifetime |
| `SECURE_SSL_REDIRECT` | `False` | Redirect HTTP→HTTPS (set True in production) |
| `COOKIE_SECURE` | `False` | Require HTTPS for auth cookies |
| `COOKIE_SAMESITE` | `Lax` | SameSite policy for auth cookies |
| `EMAIL_BACKEND` | console | Django email backend class |
| `DEFAULT_FROM_EMAIL` | `no-reply@example.edu` | From address for outgoing email |

---

## Connecting the React Frontend

Set `VITE_USE_MOCK_DATA=false` in `frontend/.env` and ensure `VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1`
(or whichever host/port the backend runs on). No frontend code changes are required.

## Additional Management Commands

- `python manage.py sync_university_name` — syncs `university_name` from `launcher/university.config.json` into `InstitutionSettings`.
- `python manage.py auto_submit_expired` — auto-submits expired in-progress exam attempts (safe for scheduled/cron execution).

---

## Production Deployment Checklist

1. Set `DJANGO_DEBUG=False`.
2. Set `DJANGO_ALLOWED_HOSTS` to your domain.
3. Set `SECURE_SSL_REDIRECT=True`, `COOKIE_SECURE=True`.
4. Use a Supabase `DATABASE_URL` with `?sslmode=require`.
5. Use `gunicorn config.wsgi:application` behind Nginx.
6. Run `python manage.py migrate` on each deploy.
7. Run `python manage.py collectstatic`.
8. Never run `seed_demo_data` in production.
