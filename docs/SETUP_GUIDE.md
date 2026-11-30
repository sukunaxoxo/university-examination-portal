# Setup Guide
## University Examination Portal

---

## 1. Prerequisites

The automated Windows launcher checks for and (if missing) installs these tools via `winget`:
- **Python 3.10+** (and `pip`)
- **Node.js 18+ LTS** (and `npm`)
- **DB Browser for SQLite** *(optional — used to inspect `backend/db.sqlite3`)*

---

## 2. Automated Setup (Recommended)

1. Open the project folder in Windows File Explorer.
2. **Double-click `start.bat`** in the project root folder (or run `.\launcher\start.ps1` from PowerShell).
3. Accept the **Windows UAC** Administrator prompt.
4. On **first launch only**, the launcher will:
   - Create `backend/.venv` and install `backend/requirements.txt`.
   - Install `frontend/node_modules` from `package-lock.json`.
   - Initialize `backend/.env` and `frontend/.env` if missing.
   - Run `manage.py migrate --noinput` (without resetting any existing database).
   - Prompt once:
     ```text
     Enter your university name:
     ```
   - Prompt once (first launch only):
     ```text
     First-time setup: seed demo/mock data (matching frontend mock dataset) into SQLite? (Y/N)
     ```
5. **Django (`http://127.0.0.1:8000`)** and **Vite (`http://127.0.0.1:5173`)** start cleanly in the background (with logs in `logs/`), and the portal opens in your default browser.

> **Tip for VS Code / IDE users:** You can also run **Terminal -> Run Task -> `Start Both Servers (IDE Terminals)`** (defined in `.vscode/tasks.json`) to open Backend and Frontend as separate IDE terminal tabs.

---

## 3. Changing the University Name Later

Edit `launcher/university.config.json`:

```json
{
  "university_name": "Your University Name"
}
```

Then restart the servers (`R` in the launcher dashboard, or run `.\launcher\stop.ps1` followed by `launcher\start.bat`). Both Django (`InstitutionSettings`) and the React frontend pick up the updated name automatically.

---

## 4. Manual Setup (Without Launcher)

### Backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py sync_university_name
.\.venv\Scripts\python.exe manage.py seed_demo_data   # optional (DEBUG=True only)
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

### Frontend
```powershell
cd frontend
npm ci
Copy-Item .env.example .env
npm run dev -- --host 127.0.0.1 --port 5173
```

---

## 5. Troubleshooting

- **Port 8000 or 5173 already in use:** Run `.\launcher\stop.ps1` to stop tracked portal processes, or close the conflicting application.
- **Logs:** Inspect `logs/launcher.log`, `logs/backend.log`, `logs/frontend.log`, and `logs/startup-errors.log`.
- **Database backups:** Timestamped SQLite backups are stored in `database/backups/` and never overwrite previous backups.
