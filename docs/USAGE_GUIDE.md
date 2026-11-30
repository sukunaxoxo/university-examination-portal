# Usage Guide
## University Examination Portal

---

## 1. Terminal Launcher Dashboard

After launching `start.bat` (or `.\launcher\start.ps1`), the launcher displays a live status dashboard:

```text
==========================================
     UNIVERSITY EXAMINATION PORTAL
==========================================

University: <Configured Name>

Python:       Installed
Node.js:      Installed
npm:          Installed
DB Browser:   Available

Database:     Connected
Backend:      RUNNING  (http://127.0.0.1:8000)
Frontend:     RUNNING  (http://127.0.0.1:5173)

------------------------------------------
D - Open Database
L - View Logs
B - Backup Database
R - Restart Servers
Q - Stop and Exit
==========================================
```

- **`D`** — Opens `backend/db.sqlite3` in DB Browser for SQLite.
- **`L`** — Displays the latest entries from `launcher.log`, `backend.log`, and `frontend.log`.
- **`B`** — Creates a timestamped backup in `database/backups/db_backup_YYYYMMDD_HHMMSS.sqlite3`.
- **`R`** — Restarts only the project's tracked Backend and Frontend terminals.
- **`Q`** — Stops only the project's tracked servers and exits cleanly.

---

## 2. Demo Credentials (If Seeded on First Launch)

| Role | Portal URL | Username | Password |
| :--- | :--- | :--- | :--- |
| **Administrator** | `/login/admin` | `admin.demo` | `Demo@2026` |
| **Faculty** | `/login/faculty` | `faculty.demo` | `Demo@2026` |
| **Student** | `/login/student` | `student.demo` | `Demo@2026` |

> Accounts are strictly role-scoped. Signing in with a student account on `/login/admin` will be rejected with `PORTAL_ROLE_MISMATCH`.

---

## 3. Role Workflows

### 3.1 Portal Selection & Sign-In
Open `http://127.0.0.1:5173/portals` and choose **Student Portal**, **Faculty Portal**, or **Administrator Portal**.

![Portal Selector](../screenshots/01b_portals.png)

### 3.2 Administrator Workflow
1. Sign in at `/login/admin`.
2. Review institutional metrics, recent users, active exams, and audit events on `/admin/dashboard`.
3. Use the left sidebar to manage **Users**, **Departments**, **Classes**, **Subjects**, **Examinations**, **Results**, **Announcements**, **Audit Logs**, and **Settings**.

![Administrator Dashboard](../screenshots/03_admin_dashboard.png)

### 3.3 Faculty Workflow
1. Sign in at `/login/faculty`.
2. Author subject questions in **Question Bank** (`/faculty/questions`).
3. Create and schedule exams in **Examinations** (`/faculty/examinations`), publish them, review submissions, and release results.
4. Create self-paced **Practice Quizzes** (`/faculty/quizzes`) and review **Analytics** (`/faculty/analytics`).

![Faculty Dashboard](../screenshots/14_faculty_dashboard.png)

### 3.4 Student Workflow
1. Sign in at `/login/student`.
2. View live countdowns and active exams on **Overview** (`/student/dashboard`) or **Examinations** (`/student/examinations`).
3. Click **Start** to sit a live exam, save answers, and submit before the window closes.
4. Track **Practice** quizzes, **Results**, **History**, and **Performance** analytics from the sidebar.

| Student Dashboard | Available Examinations |
| :---: | :---: |
| ![Student Dashboard](../screenshots/21_student_dashboard.png) | ![Available Examinations](../screenshots/22_student_exams.png) |

---

## 4. Stopping the Application

Press **`Q`** inside the launcher dashboard, or run:
```powershell
.\launcher\stop.ps1
```
