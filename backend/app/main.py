import asyncio
from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from sqlalchemy import inspect, text
from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.core.security import limiter
from app.models import patient as _patient_models  # noqa: F401
from app.models import hms as _hms_models  # noqa: F401
from app.routers import admin, analytics, appointments, chat, departments, doctors, hms, patient, seo
from app.seed import seed_database
from app.services.email_service import run_due_reminders

logger = logging.getLogger(__name__)


# Background asyncio task that wakes up every 5 minutes to send due 24-hour and 2-hour
# appointment email reminders using a short-lived database session.
async def _reminder_loop():
    while True:
        db = SessionLocal()
        try:
            run_due_reminders(db)
        except Exception as exc:
            logger.warning("Reminder loop error: %s", exc)
        finally:
            db.close()
        await asyncio.sleep(300)


# Lightweight startup migration that adds `languages_json` and `consultation_room`
# to existing `doctors` tables without requiring a separate migration tool.
def _ensure_doctor_columns() -> None:
    inspector = inspect(engine)
    if "doctors" not in inspector.get_table_names():
        return
    existing = {col["name"] for col in inspector.get_columns("doctors")}
    with engine.begin() as conn:
        if "languages_json" not in existing:
            conn.execute(
                text(
                    "ALTER TABLE doctors ADD COLUMN languages_json TEXT NOT NULL DEFAULT '[\"English\", \"Hindi\"]'"
                )
            )
        if "consultation_room" not in existing:
            conn.execute(
                text(
                    "ALTER TABLE doctors ADD COLUMN consultation_room VARCHAR(160) NOT NULL DEFAULT 'Main OPD Block'"
                )
            )


# Lightweight startup migration that adds the nullable `patient_id` foreign key
# to `appointments` so logged-in patients' bookings link to their portal account.
def _ensure_appointment_patient_column() -> None:
    inspector = inspect(engine)
    if "appointments" not in inspector.get_table_names():
        return
    existing = {col["name"] for col in inspector.get_columns("appointments")}
    if "patient_id" not in existing:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE appointments ADD COLUMN patient_id VARCHAR(36) NULL"))


# Cross-database (SQLite & PostgreSQL) startup migration that adds RBAC columns
# (`full_name`, `email`, `role`, `doctor_id`, `is_active`, `created_at`) to `admin_users`
# and `user_role` to `admin_audit_logs` safely on existing tables.
def _ensure_hms_columns() -> None:
    inspector = inspect(engine)
    tables = inspector.get_table_names()
    is_postgres = engine.dialect.name == "postgresql"
    bool_default = "TRUE" if is_postgres else "1"
    ts_col_def = (
        "TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP"
        if is_postgres
        else "DATETIME NOT NULL DEFAULT '2026-01-01 00:00:00'"
    )

    with engine.begin() as conn:
        if "admin_users" in tables:
            cols = {c["name"] for c in inspector.get_columns("admin_users")}
            if "full_name" not in cols:
                conn.execute(text("ALTER TABLE admin_users ADD COLUMN full_name VARCHAR(120) NOT NULL DEFAULT 'Hospital Administrator'"))
            if "email" not in cols:
                conn.execute(text("ALTER TABLE admin_users ADD COLUMN email VARCHAR(150) NOT NULL DEFAULT ''"))
            if "role" not in cols:
                conn.execute(text("ALTER TABLE admin_users ADD COLUMN role VARCHAR(30) NOT NULL DEFAULT 'super_admin'"))
            if "doctor_id" not in cols:
                conn.execute(text("ALTER TABLE admin_users ADD COLUMN doctor_id VARCHAR(50) NULL"))
            if "is_active" not in cols:
                conn.execute(text(f"ALTER TABLE admin_users ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT {bool_default}"))
            if "created_at" not in cols:
                conn.execute(text(f"ALTER TABLE admin_users ADD COLUMN created_at {ts_col_def}"))
        if "admin_audit_logs" in tables:
            cols = {c["name"] for c in inspector.get_columns("admin_audit_logs")}
            if "user_role" not in cols:
                conn.execute(text("ALTER TABLE admin_audit_logs ADD COLUMN user_role VARCHAR(30) NOT NULL DEFAULT 'super_admin'"))


# FastAPI lifespan handler: creates missing tables, runs schema migrations,
# seeds demo hospital data if empty, and manages the background email reminder task.
@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    _ensure_doctor_columns()
    _ensure_appointment_patient_column()
    _ensure_hms_columns()
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    reminder_task = asyncio.create_task(_reminder_loop())
    try:
        yield
    finally:
        reminder_task.cancel()
        try:
            await reminder_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="CityCare Hospital API",
    description="Backend API for CityCare Hospital Appointment & Reception System",
    version="1.0.0",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Middleware that blocks oversized request bodies (> 1 MB) and attaches
# security headers (nosniff, DENY framing, strict referrer policy) to every API response.
@app.middleware("http")
async def security_and_size_middleware(request: Request, call_next):
    content_length = request.headers.get("content-length")
    if content_length and int(content_length) > 1_048_576:
        return JSONResponse(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            content={"detail": "Request payload too large (max 1 MB)"},
        )
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response

app.include_router(departments.router)
app.include_router(doctors.router)
app.include_router(appointments.router)
app.include_router(chat.router)
app.include_router(admin.router)
app.include_router(hms.router)
app.include_router(analytics.router)
app.include_router(patient.router)
app.include_router(seo.router)


@app.get("/api/health")
def health_check():
    return {"status": "ok", "hospital": "CityCare Hospital", "timezone": settings.TIMEZONE}
