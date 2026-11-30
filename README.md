# University Examination Portal

A full-stack university examination management platform built with **Django + Django REST Framework** (backend), **SQLite** (local database), and **React + TypeScript + Vite** (frontend).

---

## Screenshots

| Portal Selector | Administrator Dashboard |
| :---: | :---: |
| ![Portal Selector](screenshots/01b_portals.png) | ![Administrator Dashboard](screenshots/03_admin_dashboard.png) |

| Faculty Dashboard | Student Dashboard |
| :---: | :---: |
| ![Faculty Dashboard](screenshots/14_faculty_dashboard.png) | ![Student Dashboard](screenshots/21_student_dashboard.png) |

---

## Documentation (`docs/`)

- [Software Requirements Specification (SRS)](docs/SRS.md)
- [System & Technical Design Document (SDD / TDD)](docs/SDD_TDD.md)
- [User Interface Requirements & Design (UIRD)](docs/UIRD.md)
- [Quality & Testing Design Document (QDD)](docs/QDD.md)
- [Setup Guide](docs/SETUP_GUIDE.md)
- [Usage Guide](docs/USAGE_GUIDE.md)

---

## Project Structure

```text
University-Examination-Portal/
├── start.bat               # Double-click to launch start.ps1 as Administrator
├── launcher/
│   ├── start.ps1           # Automated dependency check, setup, and launcher
│   ├── stop.ps1            # Stops only the project's tracked server processes
│   └── university.config.json  # Generated on first launch (gitignored)
├── docs/                   # SRS, SDD/TDD, UIRD, QDD, Setup & Usage guides
├── screenshots/            # Portal UI screenshots
├── .vscode/tasks.json      # Optional IDE tasks to open servers in IDE terminal tabs
├── .gitignore
├── README.md
├── backend/                # Django + DRF REST API
│   ├── manage.py
│   ├── requirements.txt
│   ├── config/             # Settings, URL routing, ASGI/WSGI
│   ├── apps/               # Modular Django applications
│   └── db.sqlite3          # Active SQLite database (local, gitignored)
├── frontend/               # React + TypeScript + Vite application
│   ├── package.json
│   ├── package-lock.json
│   ├── public/
│   └── src/
├── database/
│   └── backups/            # Timestamped SQLite backups (gitignored)
├── logs/                   # Launcher, backend, frontend & error logs (gitignored)
└── .runtime/               # Tracked PIDs, seed flag & dependency hashes (gitignored)
```

---

## Quick Start (Windows)

1. Double-click **`start.bat`** in the project root folder (or run `.\launcher\start.ps1` in PowerShell).
2. Accept the Windows UAC Administrator prompt.
3. On first launch, enter your university name and choose whether to seed initial demo data (`Y/N`).
4. **Backend (`http://127.0.0.1:8000`)** and **Frontend (`http://127.0.0.1:5173`)** start cleanly in the background, and the portal opens in your browser.
5. Press `Q` in the launcher dashboard or run `.\launcher\stop.ps1` to stop both servers cleanly.

---

## Demo Credentials (If Seeded on First Launch)

| Role | Username | Password |
| :--- | :--- | :--- |
| Administrator | `admin.demo` | `Demo@2026` |
| Faculty | `faculty.demo` | `Demo@2026` |
| Student | `student.demo` | `Demo@2026` |
