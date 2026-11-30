# Quality & Testing Design Document (QDD)
## University Examination Portal

---

## 1. Testing Strategy

The project validates correctness across three layers:
1. **Unit & Model Tests:** Custom `User` model, exception envelope formatting, pagination metadata, and settings configuration.
2. **Integration & API Security Tests:** Role-based access control, IDOR protection, academic uniqueness/archive guards, exam lifecycle transitions, attempt engine, and audit log redaction.
3. **Property-Based Tests (Hypothesis):** 14 behavioral invariants verified across randomized inputs.

---

## 2. Backend Test Suite Inventory (`97 tests`)

| Test Module | Coverage Area |
| :--- | :--- |
| `apps/accounts/tests/test_user_model.py` | Custom `User` creation, normalization, role helpers, password validation |
| `apps/common/tests/test_exceptions.py` | Standardized JSON error envelope (`code`, `message`, `details`, `request_id`) |
| `apps/common/tests/test_pagination.py` | `StandardResultsPagination` page-size clamping and response structure |
| `tests/test_auth.py` | Login, CSRF enforcement, token refresh, logout blacklisting, password reset + Properties 1–3 |
| `tests/test_academic_structure.py` | Department, Class, Subject CRUD, uniqueness validation, archive/delete guards |
| `tests/test_question_bank.py` | Question validation, faculty ownership, in-use protection |
| `tests/test_exam_lifecycle.py` | Transition matrix, IDOR checks, evaluate/publish flow + Property 10 |
| `tests/test_attempts.py` | Attempt start/save/submit, expiry auto-submit, answer-key hiding + Properties 4–6, 12 |
| `tests/test_evaluation.py` | `Decimal`-only scoring, grading thresholds + Properties 7–9, 11 |
| `tests/test_users_announcements_notifications_audit.py` | Admin user CRUD, announcements, notifications, audit redaction + Properties 13–14 |
| `tests/test_settings_configuration.py` | `InstitutionSettings`, `UNIVERSITY_NAME` loading, CORS/JWT settings |

---

## 3. Verified Behavioral Properties (1–14)

- **Property 1:** Portal-role mismatch is always rejected (`403 PORTAL_ROLE_MISMATCH`).
- **Property 2:** Logout invalidates/blacklists the refresh token.
- **Property 3:** Password reset tokens are single-use and invalidated after reset.
- **Property 4:** Answer keys (`is_correct`, `correct_option_ids`, `answer_key`) are never exposed to students during active attempts.
- **Property 5:** Attempt submission is idempotent.
- **Property 6:** Saving answers updates in place without duplicating `AttemptAnswer` rows.
- **Properties 7–9, 11:** Evaluation totals, `Decimal` precision, negative-marking bounds, and `grade_for_percentage()` consistency.
- **Property 10:** `ExamQuestion.question_snapshot` remains immutable when the source `Question` is edited.
- **Property 12:** Expired attempts cannot accept new answers and auto-submit cleanly.
- **Property 13:** `AuditLog` is append-only (no detail/mutation routes) and strips sensitive keys (`password`, `token`, etc.).
- **Property 14:** Cross-role access is blocked across all `/admin/*`, `/faculty/*`, and `/student/*` endpoints.

---

## 4. Running Verification Commands

```powershell
# Backend tests (97 tests)
cd backend
.\.venv\Scripts\pytest.exe -q

# Django system & migration checks
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run

# Frontend production build
cd ..\frontend
npm run build
```
