# User Interface Requirements & Design Document (UIRD)
## University Examination Portal

---

## 1. Visual Design System

- **Typography:** Fraunces (display headings), Manrope (body/UI), tabular numerals (`.tnum`) for scores, timers, and counts.
- **Role Color Coding:** Each portal carries a distinct accent token via `data-role` (`admin` -> ink/lime, `faculty` -> coral, `student` -> cobalt) so users always know which portal context they are in.
- **Layouts:**
  - `PublicLayout`: Top navigation bar, institutional footer (dynamically displaying the configured university name and academic year), used on `/`, `/portals`, and `/announcements`.
  - `PortalShell`: Collapsible sidebar navigation, top bar with unread notification bell + `Account menu` (`Profile`, `Sign out`), and accessible `Skip to content` landmark.

---

## 2. Portal Screens & Navigation

### 2.1 Public Landing & Portal Selector (`/`, `/portals`)
- Displays the configured university name, academic guidelines, and dedicated entry cards for Student, Faculty, and Administrator portals.

![Portal Selector](../screenshots/01b_portals.png)

### 2.2 Role-Specific Sign-In (`/login/admin`, `/login/faculty`, `/login/student`)
- Split-screen layout with role-specific left banner, username/email + password inputs with visibility toggle, forgot-password link, and inline `PORTAL_ROLE_MISMATCH` / `INVALID_CREDENTIALS` error banners.

![Administrator Sign-In](../screenshots/02a_login_admin.png)

### 2.3 Administrator Portal (`/admin/*`)
- **Overview (`/admin/dashboard`):** Metric cards (Total Students, Active Faculty, Active Exams, Total Exams, Pending Actions), participation & department charts, recent users, examination activity, and recent audit events.
- **Management Views:** Users, Students, Faculty, Departments, Classes, Subjects, Examinations oversight, Results oversight, Announcements, Audit Logs, Settings, Notifications, and Profile.

![Administrator Dashboard](../screenshots/03_admin_dashboard.png)

### 2.4 Faculty Portal (`/faculty/*`)
- **Overview (`/faculty/dashboard`):** Live/upcoming exam counts, submission & pending review KPIs, upcoming schedule, and quick actions (`Add question`, `View submissions`, `Create examination`).
- **Workspace Views:** Question Bank, Examinations, Practice Quizzes, Analytics, Announcements, Notifications, and Profile.

![Faculty Dashboard](../screenshots/14_faculty_dashboard.png)

### 2.5 Student Portal (`/student/*`)
- **Overview (`/student/dashboard`):** Upcoming/available/completed/published counters, featured Next Examination card with live countdown timer and `Start` action, score trend & subject performance charts, and recent announcements.
- **Workspace Views:** Examinations, Attempt Runner (`/student/examinations/:id/attempt`), Practice Quizzes, Results, History, Performance Analytics, Notifications, and Profile.

| Student Dashboard | Available Examinations |
| :---: | :---: |
| ![Student Dashboard](../screenshots/21_student_dashboard.png) | ![Available Examinations](../screenshots/22_student_exams.png) |

---

## 3. Accessibility & UX Standards

- Semantic landmarks (`<aside>`, `<header>`, `<main>`, `<nav>` with `aria-label`).
- Form validation feedback linked via `aria-invalid` and `aria-describedby`.
- Keyboard-accessible dropdown menus (`Account menu`) and `Skip to content` link.
- Responsive grid layout adapting from mobile single-column to desktop sidebar + multi-column KPI grids.
