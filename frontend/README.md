# University Examination Portal — Frontend (Part I)

React 19 + TypeScript (strict) + Vite + Tailwind CSS v4, routed with TanStack Router (TanStack Start). Runs entirely on mock data by default and switches to the Django REST API with one environment variable. No Lovable Cloud, Supabase Auth or browser database access.

## Local setup

```bash
npm install
cp .env.example .env        # safe placeholders only
npm run dev                 # dev server (port printed in the terminal)
npm run build && npm run preview
npm test                    # vitest: auth, attempt, scoring and visibility rules
```

| Variable | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Django API base, e.g. `http://127.0.0.1:8000/api/v1` |
| `VITE_USE_MOCK_DATA` | `true` = every service uses `src/mocks`; `false` = every service calls Django |
| `VITE_APP_NAME` | Display name |
| `VITE_UNIVERSITY_NAME` | Institutional name (auto-injected by `vite.config.ts` from `launcher/university.config.json` when present) |
| `VITE_DEFAULT_TIMEZONE` | Display timezone (default `Asia/Kolkata`) |

`VITE_*` values are public. Never put secrets in them. Add the dev server origin to Django's `CORS_ALLOWED_ORIGINS` / `CSRF_TRUSTED_ORIGINS`.

## Mock mode & demo accounts (local development only)

Password for every mock account: `Demo@2026`

| Account | Portal | Notes |
| --- | --- | --- |
| student.demo@university.test | Student | Aarav Sharma, TY-AIA-9 — one LIVE exam available |
| faculty.demo@university.test | Faculty | Dr. Meera Nair — owns DBMS & ML exams |
| admin.demo@university.test | Admin | Kavita Rao |
| pending.demo@university.test | Student | Shows the account-pending state |
| suspended.demo@university.test | Student | Shows the account-suspended state |

Signing in to the wrong portal returns `403 PORTAL_ROLE_MISMATCH`. Mock data persists in `sessionStorage` (so an exam attempt resumes after refresh); the **Mock data** pill (bottom-left, dev only) shows the active mode, simulates offline/403/404/429/500 on the next request and resets the data. Accounts are shown only in dev builds.

## Architecture

```
component → TanStack Query hook → src/services/*Service.ts → src/lib/api/client.ts → Django
                                         └─ (mock mode) src/mocks/db.ts + src/mocks/data.ts
```
- `src/types/api.ts` — contract types and enums (exact backend spelling).
- `src/lib/api/client.ts` — single fetch client: `credentials: "include"`, `X-CSRFToken` from the `csrftoken` cookie on unsafe methods, one shared refresh on 401 (no loops), `uep:session-expired` event, AbortSignal, query params.
- `src/lib/api/errors.ts` — `ApiError` normalisation of `{ "error": { code, message, details, request_id } }`.
- `src/hooks/useSession.ts` — `GET /auth/me/` is the only source of identity; portal layouts (`src/routes/student.tsx`, `faculty.tsx`, `admin.tsx`) check the returned role. Guards are UX; Django is the security boundary.
- Lists use DRF pagination `{ count, next, previous, results }` with `page`, `page_size`, `search`, `ordering` and filter params.

## Routes

Public: `/`, `/portals`, `/login/{student,faculty,admin}`, `/forgot-password`, `/reset-password?uid=&token=`, `/announcements`, `/announcements/:id`, `/access-denied`, `/session-expired`, `/account-pending`, `/account-suspended`, `/maintenance`, `/500`, `/404` (plus a catch-all not-found).
Student: `dashboard`, `profile`, `examinations`, `examinations/:id`, `…/:id/instructions`, `…/:id/attempt`, `practice`, `practice/:id`, `results`, `results/:id`, `history`, `analytics`, `notifications`.
Faculty: `dashboard`, `profile`, `questions`, `questions/create`, `questions/:id/edit`, `examinations`, `examinations/create`, `examinations/:id`, `…/:id/edit`, `…/:id/submissions`, `…/:id/results`, `quizzes`, `analytics`, `announcements`, `notifications`.
Admin: `dashboard`, `profile`, `users`, `users/students`, `users/faculty`, `users/create`, `users/:id`, `departments`, `classes`, `subjects`, `examinations`, `examinations/:id`, `results`, `announcements`, `audit-logs`, `settings`, `notifications`.

## Service → endpoint mapping

| Service | Endpoints |
| --- | --- |
| authService | `POST /auth/login/`, `/auth/logout/`, `/auth/token/refresh/` (client), `GET /auth/me/`, `POST /auth/password/forgot/`, `/auth/password/reset/`, `/auth/password/change/` |
| publicService | `GET /public/institution/`, `/public/announcements/`, `/public/announcements/{id}/` |
| studentService | `/student/dashboard/`, `profile/` (GET, PATCH), `subjects/`, `examinations/`, `examinations/{id}/`, `examinations/{id}/start/`, `attempts/{id}/`, `attempts/{id}/answers/` (PATCH), `attempts/{id}/submit/`, `practice/`, `practice/{id}/`, `practice/{id}/start/`, `practice-attempts/{id}/answers/`, `practice-attempts/{id}/submit/`, `results/`, `results/{id}/`, `history/`, `analytics/` |
| facultyService | `/faculty/dashboard/`, `profile/`, `subjects/`, `classes/`, `questions/` CRUD, `examinations/` CRUD, `{id}/schedule/`, `{id}/publish/`, `{id}/cancel/`, `{id}/submissions/`, `{id}/results/`, `{id}/results/publish/`, `quizzes/` CRUD, `analytics/`, `announcements/` |
| adminService | `/admin/dashboard/`, `profile/`, `users/` CRUD, `users/{id}/activate|deactivate/`, `students/`, `faculty/`, `departments|classes|subjects/` CRUD + `archive/`, `assignments/students/`, `examinations/`, `examinations/{id}/`, `results/`, `announcements/` CRUD + `publish|archive/`, `audit-logs/`, `settings/` |
| notificationService | `/{role}/notifications/`, `/{role}/notifications/{id}/read/`, `/{role}/notifications/read-all/` |

## Contract assumptions (need matching backend support)

1. `POST /faculty/examinations/{id}/evaluate/` — finalises evaluation (COMPLETED → EVALUATED). Not in the baseline list.
2. `POST /admin/examinations/{id}/cancel/` with `{ reason }` — exceptional admin cancellation, audited.
3. `/faculty/examinations/{id}/publish/` is treated as "open the availability window now" (SCHEDULED → LIVE).
4. `GET /admin/notifications/` mirrors the student/faculty notification endpoints.
5. Student exam list returns a derived `student_state` (UPCOMING, AVAILABLE, IN_PROGRESS, COMPLETED, EVALUATED, PUBLISHED, CANCELLED) and an `attempt` summary; the attempt page reads `attempt.id` from the exam detail.
6. Practice answer PATCH returns `{ saved, feedback }` (feedback only when the quiz allows instant feedback); practice submit returns `{ score, total, correct, incorrect, unanswered, feedback[] }`.
7. Admin `POST /admin/assignments/students/` returns a per-row report `[{ id, name, ok, message }]`.
8. Detail responses are returned directly (no `{ data }` envelope).

## Deliberately deferred

- Bulk CSV import of questions/users — UI states it appears once the backend import endpoint exists.
- Attachment upload/download — metadata is shown; files are served by the backend later.
- Exports are client-side CSV of data already returned to the signed-in user.

## Runtime independence

Builds and runs with `npm install && npm run dev` / `npm run build`. `@lovable.dev/vite-tanstack-config` is a dev-time Vite preset only (plugins + aliases); no Lovable service is called at runtime.
