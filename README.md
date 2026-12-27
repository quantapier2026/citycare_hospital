# CityCare Hospital — AI-Powered Appointment Booking System

> **Disclaimer:** This is a learning and demonstration project using **fictional doctors, schedules, and test patient data**. It is **not** intended for real-world clinical use without formal security, privacy, and healthcare regulatory compliance (e.g., HIPAA / DISHA / DPDP).

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide Icons
- **Backend:** Python 3, FastAPI, SQLAlchemy, Pydantic, SQLite (WAL mode)
- **AI:** Anthropic Claude API (with deterministic Demo Mode fallback)
- **Security:** Bcrypt password hashing, JWT Bearer auth, SlowAPI rate limiting, CORS, security headers

## Local Development Setup

### 1. Backend (FastAPI)
```bash
cd backend
python3 -m venv venv
./venv/bin/pip install -r requirements.txt
cp .env.example .env
./venv/bin/uvicorn app.main:app --reload --port 8000
```
- API Docs: `http://localhost:8000/docs`
- Health Check: `http://localhost:8000/api/health`

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev -- --port 5173
```
- Website: `http://localhost:5173`
- Admin Login: `http://localhost:5173/admin/login` (default demo credentials in `backend/.env`)

## Environment Variables (`backend/.env`)
- `SECRET_KEY`: JWT signing key (must be changed in production)
- `ANTHROPIC_API_KEY`: Optional; if empty, chatbot runs in **Demo Mode**
- `EMAIL_MODE`: `dev` (saves HTML preview in SQLite) or `smtp`
- `CORS_ORIGINS`: Comma-separated allowed origins

## Running Tests
```bash
cd backend
./venv/bin/python -m pytest -v
```
```bash
cd frontend
npm run build
```

## Production Deployment Checklist
1. Set `SECRET_KEY` and `ADMIN_DEFAULT_PASSWORD` to strong random values.
2. Set `CORS_ORIGINS` to your HTTPS frontend domain.
3. Run FastAPI behind HTTPS (Nginx / Caddy / Cloud Load Balancer) with `uvicorn app.main:app --host 0.0.0.0 --port 8000`.
4. Build frontend (`npm run build`) and serve `frontend/dist/` via CDN/Vercel/Nginx.
5. Back up `citycare.db` regularly before any schema updates.

Updated via Antigravity
