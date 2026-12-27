# Analytics & Reports Centre router (/api/admin/analytics/*):
# Protected by `super_admin` and `hospital_admin` RBAC. Computes Asia/Kolkata (IST) KPIs,
# appointment trends, aggregate patient stats, department/doctor workload, honest PaymentRecord
# financials, rule-based operational insights, and CSV/XLSX/PDF report exports.
from __future__ import annotations

import csv
from datetime import date, datetime, timedelta, timezone
import io
import re
from typing import Any
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_roles
from app.models.admin import AdminUser
from app.models.appointment import Appointment
from app.models.audit_log import AdminAuditLog
from app.models.department import Department
from app.models.doctor import Doctor
from app.models.hms import HospitalSettings, PaymentRecord
from app.models.patient import Patient

router = APIRouter(prefix="/api/admin/analytics", tags=["Analytics & Reports"])

IST = ZoneInfo("Asia/Kolkata")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
VALID_STATUSES = {"pending", "confirmed", "cancelled", "completed"}
VALID_PAYMENT_STATUSES = {"paid", "pending", "failed", "refunded"}
DAY_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
REPORT_TYPES = {
    "daily_appointments": "Daily Appointment Report",
    "weekly_appointments": "Weekly Appointment Report",
    "monthly_appointments": "Monthly Appointment Report",
    "patient_registrations": "Patient Registration Report",
    "department_performance": "Department Performance Report",
    "doctor_performance": "Doctor Performance Report",
    "appointment_cancellations": "Appointment Cancellation Report",
    "email_verification": "Email Verification Report",
    "financial": "Financial Report",
}
MAX_EXPORT_ROWS = 10_000


def _now_ist() -> datetime:
    return datetime.now(IST)


def _today_ist() -> date:
    return _now_ist().date()


def _to_ist_str(dt: datetime | None, fmt: str = "%Y-%m-%d %H:%M IST") -> str:
    if dt is None:
        return ""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(IST).strftime(fmt)


def _to_ist_date(dt: datetime | None) -> date | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(IST).date()


def _parse_date(value: str, field_name: str) -> date:
    if not DATE_RE.match(value):
        raise HTTPException(
            status_code=400,
            detail=f"Invalid {field_name} format. Expected YYYY-MM-DD.",
        )
    try:
        return datetime.strptime(value, "%Y-%m-%d").date()
    except ValueError as exc:
        raise HTTPException(
            status_code=400, detail=f"Invalid {field_name} calendar date."
        ) from exc


def _resolve_date_range(
    range_key: str,
    date_from: str = "",
    date_to: str = "",
) -> tuple[date | None, date | None, date | None, date | None, str]:
    """Return (start, end, prev_start, prev_end, label) in IST."""
    today = _today_ist()
    rk = (range_key or "30d").lower().strip()

    if rk == "today":
        start, end, label = today, today, "Today"
    elif rk == "7d":
        start, end, label = today - timedelta(days=6), today, "Last 7 Days"
    elif rk == "30d":
        start, end, label = today - timedelta(days=29), today, "Last 30 Days"
    elif rk == "90d":
        start, end, label = today - timedelta(days=89), today, "Last 90 Days"
    elif rk == "6m":
        start, end, label = today - timedelta(days=179), today, "Last 6 Months"
    elif rk == "12m":
        start, end, label = today - timedelta(days=364), today, "Last 12 Months"
    elif rk == "all":
        return None, None, None, None, "All Time"
    elif rk == "custom":
        if not date_from and not date_to:
            return None, None, None, None, "All Time"
        if not date_from or not date_to:
            raise HTTPException(
                status_code=400,
                detail="Both date_from and date_to are required for custom range.",
            )
        start = _parse_date(date_from, "date_from")
        end = _parse_date(date_to, "date_to")
        if start > end:
            raise HTTPException(
                status_code=400,
                detail="date_from cannot be after date_to.",
            )
        label = f"{start.isoformat()} to {end.isoformat()}"
    else:
        raise HTTPException(
            status_code=400,
            detail="Invalid range. Use today, 7d, 30d, 90d, 6m, 12m, all, or custom.",
        )

    span_days = (end - start).days + 1
    prev_end = start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=span_days - 1)
    return start, end, prev_start, prev_end, label


def _pct_change(current: float, previous: float) -> float | None:
    if previous == 0:
        return None
    return round(((current - previous) / previous) * 100.0, 1)


def _trend_dir(current: float, previous: float) -> str:
    if previous == 0:
        return "none"
    if current > previous:
        return "up"
    if current < previous:
        return "down"
    return "flat"


def _kpi(
    key: str,
    label: str,
    value: int | float,
    previous_value: int | float | None,
    unit: str = "",
) -> dict[str, Any]:
    if previous_value is None:
        return {
            "key": key,
            "label": label,
            "value": value,
            "previous_value": None,
            "change_pct": None,
            "trend": "none",
            "unit": unit,
        }
    return {
        "key": key,
        "label": label,
        "value": value,
        "previous_value": previous_value,
        "change_pct": _pct_change(float(value), float(previous_value)),
        "trend": _trend_dir(float(value), float(previous_value)),
        "unit": unit,
    }


def _parse_slot_hour(time_str: str) -> str:
    raw = (time_str or "").strip().upper()
    for fmt in ("%I:%M %p", "%I:%M%p", "%H:%M"):
        try:
            dt = datetime.strptime(raw, fmt)
            return dt.strftime("%I:00 %p")
        except ValueError:
            continue
    return raw or "Unspecified"


def _slot_hour_sort_key(label: str) -> int:
    try:
        return datetime.strptime(label, "%I:00 %p").hour
    except ValueError:
        return 99


def _apply_appt_filters(
    q,
    start: date | None,
    end: date | None,
    department_id: str = "",
    doctor_id: str = "",
    status: str = "",
):
    if start is not None:
        q = q.filter(Appointment.appointment_date >= start.isoformat())
    if end is not None:
        q = q.filter(Appointment.appointment_date <= end.isoformat())
    if department_id and department_id != "all":
        q = q.filter(Appointment.department_id == department_id)
    if doctor_id and doctor_id != "all":
        q = q.filter(Appointment.doctor_id == doctor_id)
    if status and status != "all":
        if status not in VALID_STATUSES:
            raise HTTPException(status_code=400, detail="Invalid appointment status filter.")
        q = q.filter(Appointment.status == status)
    return q


def _patient_created_bounds(start: date | None, end: date | None) -> tuple[datetime | None, datetime | None]:
    dt_start = (
        datetime(start.year, start.month, start.day, 0, 0, 0, tzinfo=IST).astimezone(timezone.utc)
        if start is not None
        else None
    )
    dt_end = (
        datetime(end.year, end.month, end.day, 23, 59, 59, 999999, tzinfo=IST).astimezone(timezone.utc)
        if end is not None
        else None
    )
    return dt_start, dt_end


def _count_patients_between(db: Session, start: date | None, end: date | None) -> int:
    q = db.query(func.count(Patient.id))
    dt_start, dt_end = _patient_created_bounds(start, end)
    if dt_start is not None:
        q = q.filter(Patient.created_at >= dt_start)
    if dt_end is not None:
        q = q.filter(Patient.created_at <= dt_end)
    return int(q.scalar() or 0)


def _get_hospital_name(db: Session) -> str:
    cfg = db.query(HospitalSettings).filter(HospitalSettings.id == 1).first()
    return cfg.hospital_name if cfg and cfg.hospital_name else "CityCare Hospital"


def _audit(
    db: Session,
    admin: AdminUser,
    action: str,
    target_type: str,
    target_id: str,
    details: str,
) -> None:
    db.add(
        AdminAuditLog(
            admin_username=admin.username,
            user_role=admin.role,
            action=action,
            target_type=target_type,
            target_id=target_id,
            details=details[:500],
        )
    )
    db.commit()


def _csv_safe(value: Any) -> Any:
    if isinstance(value, str) and value and value[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{value}"
    return value


def _rate(part: int, whole: int) -> float:
    if whole <= 0:
        return 0.0
    return round((part / whole) * 100.0, 1)


def _month_bounds(ref: date) -> tuple[date, date]:
    start = date(ref.year, ref.month, 1)
    if ref.month == 12:
        next_start = date(ref.year + 1, 1, 1)
    else:
        next_start = date(ref.year, ref.month + 1, 1)
    return start, next_start - timedelta(days=1)


# ---------------- 1. ANALYTICS OVERVIEW ----------------


@router.get("/overview")
def get_analytics_overview(
    range_key: str = Query(default="30d", alias="range"),
    date_from: str = Query(default=""),
    date_to: str = Query(default=""),
    department_id: str = Query(default=""),
    doctor_id: str = Query(default=""),
    status: str = Query(default=""),
    _: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    start, end, prev_start, prev_end, range_label = _resolve_date_range(range_key, date_from, date_to)
    today = _today_ist()
    today_str = today.isoformat()

    total_patients = int(db.query(func.count(Patient.id)).scalar() or 0)
    total_doctors = int(db.query(func.count(Doctor.id)).scalar() or 0)
    total_departments = int(db.query(func.count(Department.id)).scalar() or 0)

    this_month_start, this_month_end = _month_bounds(today)
    prev_month_end = this_month_start - timedelta(days=1)
    prev_month_start, _ = _month_bounds(prev_month_end)
    new_patients_this_month = _count_patients_between(db, this_month_start, this_month_end)
    new_patients_prev_month = _count_patients_between(db, prev_month_start, prev_month_end)

    cur_q = _apply_appt_filters(db.query(Appointment), start, end, department_id, doctor_id, status)
    cur_appts = cur_q.all()

    prev_appts: list[Appointment] = []
    if prev_start is not None and prev_end is not None:
        prev_q = _apply_appt_filters(
            db.query(Appointment), prev_start, prev_end, department_id, doctor_id, status
        )
        prev_appts = prev_q.all()

    def _summarize(rows: list[Appointment], span_days: int | None):
        total = len(rows)
        completed = sum(1 for a in rows if a.status == "completed")
        pending = sum(1 for a in rows if a.status in ("pending", "confirmed"))
        cancelled = sum(1 for a in rows if a.status == "cancelled")
        completion_rate = _rate(completed, total)
        cancellation_rate = _rate(cancelled, total)
        avg_daily = round(total / span_days, 2) if span_days and span_days > 0 else 0.0
        return total, completed, pending, cancelled, completion_rate, cancellation_rate, avg_daily

    if start is not None and end is not None:
        cur_span = (end - start).days + 1
    elif cur_appts:
        dates = [a.appointment_date for a in cur_appts if DATE_RE.match(a.appointment_date)]
        if dates:
            dmin = datetime.strptime(min(dates), "%Y-%m-%d").date()
            dmax = datetime.strptime(max(dates), "%Y-%m-%d").date()
            cur_span = max((dmax - dmin).days + 1, 1)
        else:
            cur_span = 1
    else:
        cur_span = 1

    c_tot, c_comp, c_pend, c_canc, c_comp_rate, c_canc_rate, c_avg = _summarize(cur_appts, cur_span)
    if prev_start is not None and prev_end is not None:
        p_span = (prev_end - prev_start).days + 1
        p_tot, p_comp, p_pend, p_canc, p_comp_rate, p_canc_rate, p_avg = _summarize(prev_appts, p_span)
    else:
        p_tot = p_comp = p_pend = p_canc = p_comp_rate = p_canc_rate = p_avg = None  # type: ignore[assignment]

    today_q = _apply_appt_filters(db.query(Appointment), today, today, department_id, doctor_id, status)
    today_count = today_q.count()
    yesterday = today - timedelta(days=1)
    yesterday_count = _apply_appt_filters(
        db.query(Appointment), yesterday, yesterday, department_id, doctor_id, status
    ).count()

    period_patients = _count_patients_between(db, start, end) if start and end else total_patients
    prev_period_patients = (
        _count_patients_between(db, prev_start, prev_end) if prev_start and prev_end else None
    )

    kpis = [
        _kpi("total_patients", "Total Registered Patients", total_patients, prev_period_patients),
        _kpi("new_patients_month", "New Patients This Month", new_patients_this_month, new_patients_prev_month),
        _kpi("total_doctors", "Total Doctors", total_doctors, None),
        _kpi("total_departments", "Total Departments", total_departments, None),
        _kpi("total_appointments", "Total Appointments", c_tot, p_tot),
        _kpi("todays_appointments", "Today's Appointments", today_count, yesterday_count),
        _kpi("completed_appointments", "Completed Appointments", c_comp, p_comp),
        _kpi("pending_appointments", "Pending Appointments", c_pend, p_pend),
        _kpi("cancelled_appointments", "Cancelled Appointments", c_canc, p_canc),
        _kpi("completion_rate", "Completion Rate", c_comp_rate, p_comp_rate, unit="%"),
        _kpi("cancellation_rate", "Cancellation Rate", c_canc_rate, p_canc_rate, unit="%"),
        _kpi("avg_daily_appointments", "Avg Daily Appointments", c_avg, p_avg),
    ]

    return {
        "range": {
            "key": range_key,
            "label": range_label,
            "date_from": start.isoformat() if start else None,
            "date_to": end.isoformat() if end else None,
            "prev_from": prev_start.isoformat() if prev_start else None,
            "prev_to": prev_end.isoformat() if prev_end else None,
            "span_days": cur_span,
        },
        "generated_at": _now_ist().isoformat(),
        "timezone": "Asia/Kolkata",
        "period_new_patients": period_patients,
        "today_date": today_str,
        "kpis": kpis,
    }


# ---------------- 2. APPOINTMENT ANALYTICS ----------------


def _build_appointment_series(rows: list[Appointment]) -> dict[str, Any]:
    daily_map: dict[str, dict[str, int]] = {}
    weekly_map: dict[str, dict[str, int]] = {}
    monthly_map: dict[str, dict[str, int]] = {}
    status_counts = {"pending": 0, "confirmed": 0, "completed": 0, "cancelled": 0}
    day_counts = {d: 0 for d in DAY_ORDER}
    hour_counts: dict[str, int] = {}

    for a in rows:
        st = a.status if a.status in status_counts else "pending"
        status_counts[st] += 1

        d_str = a.appointment_date
        d_entry = daily_map.setdefault(d_str, {"date": d_str, "total": 0, "completed": 0, "cancelled": 0, "pending": 0})  # type: ignore[arg-type]
        d_entry["total"] += 1
        if st == "completed":
            d_entry["completed"] += 1
        elif st == "cancelled":
            d_entry["cancelled"] += 1
        else:
            d_entry["pending"] += 1

        if DATE_RE.match(d_str):
            dt = datetime.strptime(d_str, "%Y-%m-%d").date()
            iso_year, iso_week, _ = dt.isocalendar()
            w_key = f"{iso_year}-W{iso_week:02d}"
            w_entry = weekly_map.setdefault(w_key, {"week": w_key, "total": 0, "completed": 0, "cancelled": 0})  # type: ignore[arg-type]
            w_entry["total"] += 1
            if st == "completed":
                w_entry["completed"] += 1
            elif st == "cancelled":
                w_entry["cancelled"] += 1

            m_key = d_str[:7]
            m_entry = monthly_map.setdefault(m_key, {"month": m_key, "total": 0, "completed": 0, "cancelled": 0})  # type: ignore[arg-type]
            m_entry["total"] += 1
            if st == "completed":
                m_entry["completed"] += 1
            elif st == "cancelled":
                m_entry["cancelled"] += 1

            day_counts[DAY_ORDER[dt.weekday()]] += 1

        hour_label = _parse_slot_hour(a.appointment_time)
        hour_counts[hour_label] = hour_counts.get(hour_label, 0) + 1

    daily = [daily_map[k] for k in sorted(daily_map.keys())]
    weekly = [weekly_map[k] for k in sorted(weekly_map.keys())]
    monthly = [monthly_map[k] for k in sorted(monthly_map.keys())]

    running = 0
    growth = []
    for item in daily:
        running += item["total"]
        growth.append({"date": item["date"], "cumulative": running, "daily": item["total"]})

    peak_days = [{"day": d, "count": day_counts[d]} for d in DAY_ORDER]
    peak_hours = [
        {"hour": h, "count": hour_counts[h]}
        for h in sorted(hour_counts.keys(), key=_slot_hour_sort_key)
    ]

    status_dist = [
        {"status": "Confirmed", "key": "confirmed", "count": status_counts["confirmed"]},
        {"status": "Pending", "key": "pending", "count": status_counts["pending"]},
        {"status": "Completed", "key": "completed", "count": status_counts["completed"]},
        {"status": "Cancelled", "key": "cancelled", "count": status_counts["cancelled"]},
    ]

    return {
        "total": len(rows),
        "status_counts": status_counts,
        "status_distribution": status_dist,
        "completed_vs_cancelled": [
            {"name": "Completed", "count": status_counts["completed"]},
            {"name": "Cancelled", "count": status_counts["cancelled"]},
        ],
        "daily": daily,
        "weekly": weekly,
        "monthly": monthly,
        "growth": growth,
        "peak_days": peak_days,
        "peak_hours": peak_hours,
    }


@router.get("/appointments")
def get_appointment_analytics(
    range_key: str = Query(default="30d", alias="range"),
    date_from: str = Query(default=""),
    date_to: str = Query(default=""),
    compare_from: str = Query(default=""),
    compare_to: str = Query(default=""),
    department_id: str = Query(default=""),
    doctor_id: str = Query(default=""),
    status: str = Query(default=""),
    _: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    start, end, _, _, range_label = _resolve_date_range(range_key, date_from, date_to)
    rows = _apply_appt_filters(
        db.query(Appointment), start, end, department_id, doctor_id, status
    ).all()
    primary = _build_appointment_series(rows)

    comparison = None
    if compare_from and compare_to:
        c_start = _parse_date(compare_from, "compare_from")
        c_end = _parse_date(compare_to, "compare_to")
        if c_start > c_end:
            raise HTTPException(status_code=400, detail="compare_from cannot be after compare_to.")
        comp_rows = _apply_appt_filters(
            db.query(Appointment), c_start, c_end, department_id, doctor_id, status
        ).all()
        comp_data = _build_appointment_series(comp_rows)
        comparison = {
            "date_from": c_start.isoformat(),
            "date_to": c_end.isoformat(),
            "total": comp_data["total"],
            "completed": comp_data["status_counts"]["completed"],
            "cancelled": comp_data["status_counts"]["cancelled"],
            "pending": comp_data["status_counts"]["pending"] + comp_data["status_counts"]["confirmed"],
            "delta_pct": _pct_change(primary["total"], comp_data["total"]),
            "daily": comp_data["daily"],
        }

    return {
        "range_label": range_label,
        "date_from": start.isoformat() if start else None,
        "date_to": end.isoformat() if end else None,
        **primary,
        "comparison": comparison,
    }


# ---------------- 3. PATIENT ANALYTICS ----------------


@router.get("/patients")
def get_patient_analytics(
    range_key: str = Query(default="30d", alias="range"),
    date_from: str = Query(default=""),
    date_to: str = Query(default=""),
    _: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    start, end, prev_start, prev_end, range_label = _resolve_date_range(range_key, date_from, date_to)
    all_patients = db.query(
        Patient.id, Patient.email_verified, Patient.is_active, Patient.created_at
    ).all()

    total_patients = len(all_patients)
    email_verified = sum(1 for p in all_patients if p.email_verified)
    email_unverified = total_patients - email_verified

    dt_start, dt_end = _patient_created_bounds(start, end)
    period_patients = []
    reg_by_date: dict[str, int] = {}

    for p in all_patients:
        c_at = p.created_at
        if c_at.tzinfo is None:
            c_at = c_at.replace(tzinfo=timezone.utc)
        in_range = True
        if dt_start is not None and c_at < dt_start:
            in_range = False
        if dt_end is not None and c_at > dt_end:
            in_range = False
        if in_range:
            period_patients.append(p)
            d_key = c_at.astimezone(IST).strftime("%Y-%m-%d")
            reg_by_date[d_key] = reg_by_date.get(d_key, 0) + 1

    new_registrations = len(period_patients)
    prev_registrations = (
        _count_patients_between(db, prev_start, prev_end) if prev_start and prev_end else None
    )

    # Returning vs New patients strictly based on appointment counts linked to patient_id
    appt_counts_rows = (
        db.query(Appointment.patient_id, func.count(Appointment.id))
        .filter(Appointment.patient_id.isnot(None))
        .group_by(Appointment.patient_id)
        .all()
    )
    appt_count_map = {pid: int(cnt) for pid, cnt in appt_counts_rows}
    returning_patients = sum(1 for cnt in appt_count_map.values() if cnt > 1)
    single_visit_patients = sum(1 for cnt in appt_count_map.values() if cnt == 1)
    no_appointment_patients = max(total_patients - returning_patients - single_visit_patients, 0)

    trend = []
    running = 0
    for d_key in sorted(reg_by_date.keys()):
        running += reg_by_date[d_key]
        trend.append({"date": d_key, "registrations": reg_by_date[d_key], "cumulative": running})

    return {
        "range_label": range_label,
        "total_registered_patients": total_patients,
        "new_registrations": new_registrations,
        "previous_period_registrations": prev_registrations,
        "registration_growth_pct": (
            _pct_change(new_registrations, prev_registrations)
            if prev_registrations is not None
            else None
        ),
        "returning_patients": returning_patients,
        "new_single_visit_patients": single_visit_patients,
        "registered_without_appointments": no_appointment_patients,
        "email_verified": email_verified,
        "email_unverified": email_unverified,
        "email_verification_rate": _rate(email_verified, total_patients),
        "mobile_verification_supported": False,
        "mobile_verification_note": (
            "Mobile OTP verification is not currently tracked in the database schema. "
            "No simulated mobile verification figures are shown."
        ),
        "registration_trend": trend,
        "new_vs_returning": [
            {"name": "Returning (2+ visits)", "count": returning_patients},
            {"name": "Single Visit", "count": single_visit_patients},
            {"name": "No Appointments Yet", "count": no_appointment_patients},
        ],
        "email_verification_distribution": [
            {"name": "Verified", "count": email_verified},
            {"name": "Unverified", "count": email_unverified},
        ],
        "mobile_verification_distribution": [],
        "privacy_note": "Aggregate counts only. No private patient information is exposed.",
    }


# ---------------- 4. DEPARTMENT-WISE ANALYTICS ----------------


@router.get("/departments")
def get_department_analytics(
    range_key: str = Query(default="30d", alias="range"),
    date_from: str = Query(default=""),
    date_to: str = Query(default=""),
    department_id: str = Query(default=""),
    status: str = Query(default=""),
    _: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    start, end, _, _, range_label = _resolve_date_range(range_key, date_from, date_to)
    depts = db.query(Department).order_by(Department.name.asc()).all()
    docs = db.query(Doctor).all()
    doc_counts: dict[str, int] = {}
    for doc in docs:
        doc_counts[doc.department_id] = doc_counts.get(doc.department_id, 0) + 1

    appts = _apply_appt_filters(db.query(Appointment), start, end, "", "", status).all()
    by_dept: dict[str, dict[str, int]] = {}
    trend_map: dict[str, dict[str, Any]] = {}

    for a in appts:
        entry = by_dept.setdefault(
            a.department_id, {"total": 0, "completed": 0, "cancelled": 0, "pending": 0}
        )
        entry["total"] += 1
        if a.status == "completed":
            entry["completed"] += 1
        elif a.status == "cancelled":
            entry["cancelled"] += 1
        else:
            entry["pending"] += 1

        if department_id and department_id != "all" and a.department_id != department_id:
            continue
        t_entry = trend_map.setdefault(a.appointment_date, {"date": a.appointment_date, "total": 0})
        t_entry["total"] += 1

    rows = []
    for dept in depts:
        if department_id and department_id != "all" and dept.id != department_id:
            continue
        c = by_dept.get(dept.id, {"total": 0, "completed": 0, "cancelled": 0, "pending": 0})
        assigned = doc_counts.get(dept.id, 0)
        rows.append(
            {
                "department_id": dept.id,
                "department_name": dept.name,
                "is_active": dept.is_active,
                "assigned_doctors": assigned,
                "total_appointments": c["total"],
                "completed_appointments": c["completed"],
                "cancelled_appointments": c["cancelled"],
                "pending_appointments": c["pending"],
                "avg_appointments_per_doctor": round(c["total"] / assigned, 2) if assigned > 0 else 0.0,
                "completion_rate": _rate(c["completed"], c["total"]),
                "cancellation_rate": _rate(c["cancelled"], c["total"]),
            }
        )

    rows.sort(key=lambda r: (-r["total_appointments"], r["department_name"]))
    trends = [trend_map[k] for k in sorted(trend_map.keys())]

    return {
        "range_label": range_label,
        "selected_department_id": department_id or "all",
        "departments": rows,
        "distribution": [
            {"name": r["department_name"], "count": r["total_appointments"]}
            for r in rows
            if r["total_appointments"] > 0
        ],
        "trends": trends,
    }


# ---------------- 5. DOCTOR PERFORMANCE ANALYTICS ----------------


@router.get("/doctors")
def get_doctor_analytics(
    range_key: str = Query(default="30d", alias="range"),
    date_from: str = Query(default=""),
    date_to: str = Query(default=""),
    department_id: str = Query(default=""),
    doctor_id: str = Query(default=""),
    status: str = Query(default=""),
    _: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    start, end, _, _, range_label = _resolve_date_range(range_key, date_from, date_to)
    today_str = _today_ist().isoformat()

    depts = {d.id: d.name for d in db.query(Department).all()}
    doc_q = db.query(Doctor)
    if department_id and department_id != "all":
        doc_q = doc_q.filter(Doctor.department_id == department_id)
    if doctor_id and doctor_id != "all":
        doc_q = doc_q.filter(Doctor.id == doctor_id)
    doctors = doc_q.order_by(Doctor.name.asc()).all()

    appts = _apply_appt_filters(
        db.query(Appointment), start, end, department_id, doctor_id, status
    ).all()

    if start is not None and end is not None:
        span_days = max((end - start).days + 1, 1)
    elif appts:
        valid_dates = [a.appointment_date for a in appts if DATE_RE.match(a.appointment_date)]
        if valid_dates:
            dmin = datetime.strptime(min(valid_dates), "%Y-%m-%d").date()
            dmax = datetime.strptime(max(valid_dates), "%Y-%m-%d").date()
            span_days = max((dmax - dmin).days + 1, 1)
        else:
            span_days = 1
    else:
        span_days = 1

    stats_by_doc: dict[str, dict[str, int]] = {}
    trend_map: dict[str, int] = {}
    dept_workload: dict[str, int] = {}

    for a in appts:
        entry = stats_by_doc.setdefault(
            a.doctor_id, {"total": 0, "completed": 0, "cancelled": 0, "upcoming": 0}
        )
        entry["total"] += 1
        if a.status == "completed":
            entry["completed"] += 1
        elif a.status == "cancelled":
            entry["cancelled"] += 1
        elif a.appointment_date >= today_str:
            entry["upcoming"] += 1

        trend_map[a.appointment_date] = trend_map.get(a.appointment_date, 0) + 1
        d_name = depts.get(a.department_id, "Other")
        dept_workload[d_name] = dept_workload.get(d_name, 0) + 1

    rows = []
    for doc in doctors:
        s = stats_by_doc.get(doc.id, {"total": 0, "completed": 0, "cancelled": 0, "upcoming": 0})
        rows.append(
            {
                "doctor_id": doc.id,
                "doctor_name": doc.name,
                "department_id": doc.department_id,
                "department_name": depts.get(doc.department_id, "Other"),
                "specialty": doc.specialty,
                "consultation_fee": doc.consultation_fee,
                "is_available": doc.is_available,
                "total_appointments": s["total"],
                "completed_appointments": s["completed"],
                "cancelled_appointments": s["cancelled"],
                "upcoming_appointments": s["upcoming"],
                "completion_rate": _rate(s["completed"], s["total"]),
                "avg_appointments_per_day": round(s["total"] / span_days, 2),
            }
        )

    rows.sort(key=lambda r: (-r["total_appointments"], r["doctor_name"]))
    top_doctors = [r for r in rows if r["total_appointments"] > 0][:10]

    return {
        "range_label": range_label,
        "span_days": span_days,
        "doctors": rows,
        "top_doctors": top_doctors,
        "department_workload": [
            {"department": k, "appointments": v}
            for k, v in sorted(dept_workload.items(), key=lambda x: -x[1])
        ],
        "trends": [{"date": k, "appointments": trend_map[k]} for k in sorted(trend_map.keys())],
        "disclaimer": (
            "Appointment volume metrics reflect scheduling workload only and do not measure clinical quality or outcomes."
        ),
    }


# ---------------- 6. FINANCIAL ANALYTICS ----------------


@router.get("/finance")
def get_financial_analytics(
    range_key: str = Query(default="30d", alias="range"),
    date_from: str = Query(default=""),
    date_to: str = Query(default=""),
    payment_status: str = Query(default=""),
    _: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    total_all_records = int(db.query(func.count(PaymentRecord.id)).scalar() or 0)
    if total_all_records == 0:
        return {
            "configured": False,
            "message": "Financial analytics are unavailable until payment records are connected.",
            "note": (
                "CityCare Hospital never estimates revenue from consultation fees or booked appointments. "
                "Connect a payment gateway or record verified transactions to unlock revenue charts."
            ),
            "total_records": 0,
            "summary": None,
            "department_revenue": [],
            "payment_methods": [],
            "payment_status_distribution": [],
            "daily_revenue": [],
            "monthly_revenue_series": [],
        }

    start, end, _, _, range_label = _resolve_date_range(range_key, date_from, date_to)
    q = db.query(PaymentRecord)
    dt_start, dt_end = _patient_created_bounds(start, end)
    if dt_start is not None:
        q = q.filter(PaymentRecord.created_at >= dt_start)
    if dt_end is not None:
        q = q.filter(PaymentRecord.created_at <= dt_end)
    if payment_status and payment_status != "all":
        if payment_status not in VALID_PAYMENT_STATUSES:
            raise HTTPException(status_code=400, detail="Invalid payment_status filter.")
        q = q.filter(PaymentRecord.status == payment_status)
    records = q.all()

    today = _today_ist()
    month_prefix = today.strftime("%Y-%m")
    today_str = today.isoformat()

    total_collected = 0
    monthly_rev = 0
    daily_rev = 0
    paid_count = 0
    pending_count = 0
    failed_count = 0
    refund_count = 0
    refund_amount = 0
    methods: dict[str, int] = {}
    daily_series: dict[str, int] = {}
    monthly_series: dict[str, int] = {}
    dept_rev: dict[str, int] = {}

    appt_ids = [r.appointment_id for r in records if r.appointment_id]
    appt_dept_map: dict[str, str] = {}
    if appt_ids:
        depts = {d.id: d.name for d in db.query(Department).all()}
        for a_id, d_id in (
            db.query(Appointment.id, Appointment.department_id)
            .filter(Appointment.id.in_(appt_ids))
            .all()
        ):
            appt_dept_map[a_id] = depts.get(d_id, "Other")

    for r in records:
        d_ist = _to_ist_date(r.created_at)
        d_key = d_ist.isoformat() if d_ist else ""
        m_key = d_key[:7] if d_key else ""
        methods[r.method] = methods.get(r.method, 0) + 1
        if r.status == "paid":
            paid_count += 1
            total_collected += r.amount
            if d_key == today_str:
                daily_rev += r.amount
            if m_key == month_prefix:
                monthly_rev += r.amount
            if d_key:
                daily_series[d_key] = daily_series.get(d_key, 0) + r.amount
            if m_key:
                monthly_series[m_key] = monthly_series.get(m_key, 0) + r.amount
            dn = appt_dept_map.get(r.appointment_id, "Unlinked")
            dept_rev[dn] = dept_rev.get(dn, 0) + r.amount
        elif r.status == "pending":
            pending_count += 1
        elif r.status == "failed":
            failed_count += 1
        elif r.status == "refunded":
            refund_count += 1
            refund_amount += r.amount

    avg_txn = round(total_collected / paid_count, 2) if paid_count > 0 else 0.0

    return {
        "configured": True,
        "range_label": range_label,
        "total_records": len(records),
        "summary": {
            "total_collected_revenue": total_collected,
            "monthly_revenue": monthly_rev,
            "daily_revenue": daily_rev,
            "pending_payments": pending_count,
            "successful_payments": paid_count,
            "failed_payments": failed_count,
            "refunds_count": refund_count,
            "refunds_amount": refund_amount,
            "average_transaction_value": avg_txn,
            "currency": records[0].currency if records else "INR",
        },
        "department_revenue": [
            {"department": k, "revenue": v}
            for k, v in sorted(dept_rev.items(), key=lambda x: -x[1])
        ],
        "payment_methods": [
            {"method": k, "count": v}
            for k, v in sorted(methods.items(), key=lambda x: -x[1])
        ],
        "payment_status_distribution": [
            {"status": "Successful", "count": paid_count},
            {"status": "Pending", "count": pending_count},
            {"status": "Failed", "count": failed_count},
            {"status": "Refunded", "count": refund_count},
        ],
        "daily_revenue": [{"date": k, "revenue": daily_series[k]} for k in sorted(daily_series.keys())],
        "monthly_revenue_series": [
            {"month": k, "revenue": monthly_series[k]} for k in sorted(monthly_series.keys())
        ],
    }


# ---------------- 7. AI-POWERED (RULE-BASED) BUSINESS INSIGHTS ----------------


@router.get("/insights")
def get_business_insights(
    range_key: str = Query(default="30d", alias="range"),
    date_from: str = Query(default=""),
    date_to: str = Query(default=""),
    department_id: str = Query(default=""),
    _: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    start, end, prev_start, prev_end, range_label = _resolve_date_range(range_key, date_from, date_to)
    cur_appts = _apply_appt_filters(db.query(Appointment), start, end, department_id).all()
    prev_appts = (
        _apply_appt_filters(db.query(Appointment), prev_start, prev_end, department_id).all()
        if prev_start and prev_end
        else []
    )
    depts = {d.id: d.name for d in db.query(Department).all()}
    docs = {d.id: d.name for d in db.query(Doctor).all()}

    insights: list[dict[str, Any]] = []

    # 1. Booking volume trend
    cur_total = len(cur_appts)
    prev_total = len(prev_appts)
    if prev_start and prev_end:
        if prev_total == 0 and cur_total > 0:
            insights.append(
                {
                    "id": "booking-baseline",
                    "category": "Appointments",
                    "severity": "info",
                    "title": "New Booking Activity Recorded",
                    "observation": f"{cur_total} appointment(s) recorded during {range_label}, with no bookings in the previous equivalent period ({prev_start.isoformat()} to {prev_end.isoformat()}).",
                    "suggestion": "Continue collecting booking data over the next cycle to establish reliable period-over-period growth baselines.",
                    "date_range": range_label,
                    "metrics": {"current": cur_total, "previous": prev_total},
                }
            )
        elif prev_total > 0:
            pct = _pct_change(cur_total, prev_total)
            direction = "increased" if (pct or 0) > 0 else "decreased" if (pct or 0) < 0 else "remained flat"
            insights.append(
                {
                    "id": "booking-trend",
                    "category": "Appointments",
                    "severity": "positive" if (pct or 0) > 0 else "warning" if (pct or 0) < -15 else "info",
                    "title": f"Appointment Volume {direction.title()}",
                    "observation": f"Total bookings {direction} from {prev_total} to {cur_total} ({pct:+.1f}%) in {range_label} compared with {prev_start.isoformat()} to {prev_end.isoformat()}.",
                    "suggestion": (
                        "Ensure front-desk staffing and doctor slots match elevated demand."
                        if (pct or 0) > 10
                        else "Review slot availability and reminder campaigns to maintain steady utilization."
                    ),
                    "date_range": range_label,
                    "metrics": {"current": cur_total, "previous": prev_total, "change_pct": pct},
                }
            )

    # 2. Highest demand department
    if cur_appts:
        dept_counts: dict[str, int] = {}
        for a in cur_appts:
            dn = depts.get(a.department_id, "Other")
            dept_counts[dn] = dept_counts.get(dn, 0) + 1
        top_dept, top_count = max(dept_counts.items(), key=lambda x: x[1])
        share = _rate(top_count, cur_total)
        insights.append(
            {
                "id": "top-department",
                "category": "Departments",
                "severity": "info",
                "title": f"Highest Demand: {top_dept}",
                "observation": f"{top_dept} accounted for {top_count} of {cur_total} appointments ({share}%) during {range_label}.",
                "suggestion": f"Monitor waiting-slot availability in {top_dept} and evaluate adding OPD slots during peak days if needed.",
                "date_range": range_label,
                "metrics": {"department": top_dept, "count": top_count, "share_pct": share},
            }
        )

    # 3. Cancellation rate watch
    if cur_total > 0:
        cur_canc = sum(1 for a in cur_appts if a.status == "cancelled")
        canc_rate = _rate(cur_canc, cur_total)
        prev_canc = sum(1 for a in prev_appts if a.status == "cancelled")
        prev_canc_rate = _rate(prev_canc, prev_total) if prev_total > 0 else None
        if cur_canc > 0:
            obs = f"{cur_canc} appointment(s) ({canc_rate}%) were cancelled during {range_label}."
            if prev_canc_rate is not None:
                obs += f" Previous period cancellation rate was {prev_canc_rate}%."
            insights.append(
                {
                    "id": "cancellation-rate",
                    "category": "Cancellations",
                    "severity": "warning" if canc_rate >= 20 else "info",
                    "title": "Cancellation Rate Analysis",
                    "observation": obs,
                    "suggestion": "Enable 24-hour and 2-hour automated reminders and make rescheduling easy to reduce last-minute cancellations.",
                    "date_range": range_label,
                    "metrics": {"cancelled": cur_canc, "rate_pct": canc_rate, "previous_rate_pct": prev_canc_rate},
                }
            )

    # 4. Peak booking day
    if cur_appts:
        day_counts: dict[str, int] = {}
        for a in cur_appts:
            if DATE_RE.match(a.appointment_date):
                dt = datetime.strptime(a.appointment_date, "%Y-%m-%d").date()
                label = DAY_ORDER[dt.weekday()]
                day_counts[label] = day_counts.get(label, 0) + 1
        if day_counts:
            peak_day, peak_day_cnt = max(day_counts.items(), key=lambda x: x[1])
            insights.append(
                {
                    "id": "peak-day",
                    "category": "Scheduling",
                    "severity": "info",
                    "title": f"Peak Scheduling Day: {peak_day}",
                    "observation": f"{peak_day} had the highest volume with {peak_day_cnt} appointment(s) during {range_label}.",
                    "suggestion": f"Prioritize full reception coverage and timely slot confirmations on {peak_day}.",
                    "date_range": range_label,
                    "metrics": {"day": peak_day, "count": peak_day_cnt},
                }
            )

    # 5. Doctor workload distribution (operational only)
    if cur_appts:
        doc_counts: dict[str, int] = {}
        for a in cur_appts:
            doc_counts[docs.get(a.doctor_id, a.doctor_id)] = doc_counts.get(
                docs.get(a.doctor_id, a.doctor_id), 0
            ) + 1
        top_doc, top_doc_cnt = max(doc_counts.items(), key=lambda x: x[1])
        insights.append(
            {
                "id": "doctor-workload",
                "category": "Workload",
                "severity": "info",
                "title": "Top Appointment Volume (Scheduling Workload)",
                "observation": f"{top_doc} had the highest appointment volume with {top_doc_cnt} booking(s) in {range_label}.",
                "suggestion": "Balance scheduling across department colleagues where appropriate to prevent slot bottlenecks. Volume does not reflect clinical quality.",
                "date_range": range_label,
                "metrics": {"doctor": top_doc, "count": top_doc_cnt},
            }
        )

    # 6. Email verification rate
    total_patients = int(db.query(func.count(Patient.id)).scalar() or 0)
    verified_patients = int(
        db.query(func.count(Patient.id)).filter(Patient.email_verified == True).scalar() or 0  # noqa: E712
    )
    if total_patients > 0:
        v_rate = _rate(verified_patients, total_patients)
        insights.append(
            {
                "id": "email-verification",
                "category": "Patients",
                "severity": "warning" if v_rate < 70 else "positive",
                "title": "Patient Email Verification Status",
                "observation": f"{verified_patients} of {total_patients} registered patient accounts ({v_rate}%) have verified email addresses.",
                "suggestion": (
                    "Review OTP email delivery configuration (Resend API) and resend prompts to reduce unverified signups."
                    if v_rate < 70
                    else "Verification completion is healthy. Continue monitoring OTP delivery logs."
                ),
                "date_range": "All Registered Accounts",
                "metrics": {"verified": verified_patients, "total": total_patients, "rate_pct": v_rate},
            }
        )

    return {
        "mode": "rule_based",
        "mode_label": "Rule-Based Operational Analytics (No external AI / Zero PII shared)",
        "generated_at": _now_ist().isoformat(),
        "range_label": range_label,
        "privacy_note": "No patient names, emails, phone numbers, or sensitive records are processed or transmitted.",
        "disclaimer": "Operational insights only. Never used for medical conclusions or clinical recommendations.",
        "insights": insights,
    }


# ---------------- 8 & 9. REPORT GENERATION CENTRE & EXPORTS ----------------


def _build_report_payload(
    db: Session,
    report_type: str,
    start: date | None,
    end: date | None,
    department_id: str,
    doctor_id: str,
    status: str,
) -> tuple[str, list[str], list[dict[str, Any]], dict[str, Any]]:
    if report_type not in REPORT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported report type. Choose one of: {', '.join(sorted(REPORT_TYPES.keys()))}",
        )

    title = REPORT_TYPES[report_type]
    docs = {d.id: d for d in db.query(Doctor).all()}
    depts = {d.id: d for d in db.query(Department).all()}

    headers: list[str] = []
    rows: list[dict[str, Any]] = []
    summary: dict[str, Any] = {}

    if report_type in ("daily_appointments", "weekly_appointments", "monthly_appointments", "appointment_cancellations"):
        appts = (
            _apply_appt_filters(db.query(Appointment), start, end, department_id, doctor_id, status)
            .order_by(Appointment.appointment_date.desc(), Appointment.appointment_time.asc())
            .limit(MAX_EXPORT_ROWS)
            .all()
        )
        if report_type == "appointment_cancellations":
            appts = [a for a in appts if a.status == "cancelled"]

        headers = ["Appointment ID", "Patient Name", "Doctor", "Department", "Date", "Time", "Status", "Source"]
        rows = [
            {
                "Appointment ID": a.id,
                "Patient Name": a.patient_name,
                "Doctor": docs[a.doctor_id].name if a.doctor_id in docs else a.doctor_id,
                "Department": depts[a.department_id].name if a.department_id in depts else a.department_id,
                "Date": a.appointment_date,
                "Time": a.appointment_time,
                "Status": a.status.title(),
                "Source": a.booking_source.title(),
            }
            for a in appts
        ]
        summary = {
            "total_records": len(appts),
            "completed": sum(1 for a in appts if a.status == "completed"),
            "pending": sum(1 for a in appts if a.status in ("pending", "confirmed")),
            "cancelled": sum(1 for a in appts if a.status == "cancelled"),
        }

    elif report_type == "patient_registrations":
        dt_start, dt_end = _patient_created_bounds(start, end)
        pq = db.query(Patient).order_by(Patient.created_at.desc())
        if dt_start is not None:
            pq = pq.filter(Patient.created_at >= dt_start)
        if dt_end is not None:
            pq = pq.filter(Patient.created_at <= dt_end)
        patients = pq.limit(MAX_EXPORT_ROWS).all()
        headers = ["Patient ID", "Full Name", "Gender", "Email Verified", "Account Status", "Registered (IST)"]
        rows = [
            {
                "Patient ID": p.id,
                "Full Name": p.full_name,
                "Gender": p.gender or "Not specified",
                "Email Verified": "Verified" if p.email_verified else "Unverified",
                "Account Status": "Active" if p.is_active else "Inactive",
                "Registered (IST)": _to_ist_str(p.created_at, "%Y-%m-%d %H:%M"),
            }
            for p in patients
        ]
        summary = {
            "total_patients": len(patients),
            "verified": sum(1 for p in patients if p.email_verified),
            "unverified": sum(1 for p in patients if not p.email_verified),
            "active": sum(1 for p in patients if p.is_active),
        }

    elif report_type == "email_verification":
        dt_start, dt_end = _patient_created_bounds(start, end)
        pq = db.query(Patient).order_by(Patient.created_at.desc())
        if dt_start is not None:
            pq = pq.filter(Patient.created_at >= dt_start)
        if dt_end is not None:
            pq = pq.filter(Patient.created_at <= dt_end)
        patients = pq.limit(MAX_EXPORT_ROWS).all()
        headers = ["Patient ID", "Email Verified", "Account Active", "Registered Date (IST)"]
        rows = [
            {
                "Patient ID": p.id,
                "Email Verified": "Verified" if p.email_verified else "Unverified",
                "Account Active": "Active" if p.is_active else "Inactive",
                "Registered Date (IST)": _to_ist_str(p.created_at, "%Y-%m-%d"),
            }
            for p in patients
        ]
        verified = sum(1 for p in patients if p.email_verified)
        summary = {
            "total_accounts": len(patients),
            "verified": verified,
            "unverified": len(patients) - verified,
            "verification_rate_pct": _rate(verified, len(patients)),
        }

    elif report_type == "department_performance":
        appts = _apply_appt_filters(db.query(Appointment), start, end, department_id, "", status).all()
        doc_counts: dict[str, int] = {}
        for d in docs.values():
            doc_counts[d.department_id] = doc_counts.get(d.department_id, 0) + 1
        by_dept: dict[str, dict[str, int]] = {}
        for a in appts:
            entry = by_dept.setdefault(a.department_id, {"total": 0, "completed": 0, "cancelled": 0, "pending": 0})
            entry["total"] += 1
            if a.status == "completed":
                entry["completed"] += 1
            elif a.status == "cancelled":
                entry["cancelled"] += 1
            else:
                entry["pending"] += 1

        headers = ["Department", "Assigned Doctors", "Total", "Completed", "Pending", "Cancelled", "Avg/Doctor", "Completion %"]
        for dept in sorted(depts.values(), key=lambda x: x.name):
            if department_id and department_id != "all" and dept.id != department_id:
                continue
            c = by_dept.get(dept.id, {"total": 0, "completed": 0, "cancelled": 0, "pending": 0})
            assigned = doc_counts.get(dept.id, 0)
            rows.append(
                {
                    "Department": dept.name,
                    "Assigned Doctors": assigned,
                    "Total": c["total"],
                    "Completed": c["completed"],
                    "Pending": c["pending"],
                    "Cancelled": c["cancelled"],
                    "Avg/Doctor": round(c["total"] / assigned, 2) if assigned > 0 else 0.0,
                    "Completion %": _rate(c["completed"], c["total"]),
                }
            )
        summary = {"departments": len(rows), "total_appointments": len(appts)}

    elif report_type == "doctor_performance":
        appts = _apply_appt_filters(db.query(Appointment), start, end, department_id, doctor_id, status).all()
        today_str = _today_ist().isoformat()
        by_doc: dict[str, dict[str, int]] = {}
        for a in appts:
            entry = by_doc.setdefault(a.doctor_id, {"total": 0, "completed": 0, "cancelled": 0, "upcoming": 0})
            entry["total"] += 1
            if a.status == "completed":
                entry["completed"] += 1
            elif a.status == "cancelled":
                entry["cancelled"] += 1
            elif a.appointment_date >= today_str:
                entry["upcoming"] += 1

        headers = ["Doctor", "Department", "Total", "Completed", "Upcoming", "Cancelled", "Completion %", "Fee (INR)"]
        for doc in sorted(docs.values(), key=lambda x: x.name):
            if department_id and department_id != "all" and doc.department_id != department_id:
                continue
            if doctor_id and doctor_id != "all" and doc.id != doctor_id:
                continue
            c = by_doc.get(doc.id, {"total": 0, "completed": 0, "cancelled": 0, "upcoming": 0})
            rows.append(
                {
                    "Doctor": doc.name,
                    "Department": depts[doc.department_id].name if doc.department_id in depts else "",
                    "Total": c["total"],
                    "Completed": c["completed"],
                    "Upcoming": c["upcoming"],
                    "Cancelled": c["cancelled"],
                    "Completion %": _rate(c["completed"], c["total"]),
                    "Fee (INR)": doc.consultation_fee,
                }
            )
        summary = {"doctors": len(rows), "total_appointments": len(appts)}

    elif report_type == "financial":
        dt_start, dt_end = _patient_created_bounds(start, end)
        fq = db.query(PaymentRecord).order_by(PaymentRecord.created_at.desc())
        if dt_start is not None:
            fq = fq.filter(PaymentRecord.created_at >= dt_start)
        if dt_end is not None:
            fq = fq.filter(PaymentRecord.created_at <= dt_end)
        payments = fq.limit(MAX_EXPORT_ROWS).all()
        headers = ["Payment ID", "Appointment ID", "Amount", "Currency", "Method", "Status", "Reference", "Date (IST)"]
        rows = [
            {
                "Payment ID": p.id,
                "Appointment ID": p.appointment_id,
                "Amount": p.amount,
                "Currency": p.currency,
                "Method": p.method.upper(),
                "Status": p.status.title(),
                "Reference": p.reference_id,
                "Date (IST)": _to_ist_str(p.created_at, "%Y-%m-%d %H:%M"),
            }
            for p in payments
        ]
        summary = {
            "configured": len(payments) > 0,
            "total_transactions": len(payments),
            "collected_revenue": sum(p.amount for p in payments if p.status == "paid"),
            "note": (
                ""
                if payments
                else "No actual payment records exist in the database. Financial analytics are unavailable until payments are connected."
            ),
        }

    return title, headers, rows, summary


def _render_csv(headers: list[str], rows: list[dict[str, Any]], meta: dict[str, Any]) -> io.BytesIO:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([f"{meta['hospital_name']} — {meta['title']}"])
    writer.writerow([f"Generated At: {meta['generated_at_ist']} | Date Range: {meta['range_label']}"])
    writer.writerow([])
    writer.writerow(headers)
    for row in rows:
        writer.writerow([_csv_safe(row.get(h, "")) for h in headers])
    out = io.BytesIO(buf.getvalue().encode("utf-8-sig"))
    out.seek(0)
    return out


def _render_xlsx(headers: list[str], rows: list[dict[str, Any]], meta: dict[str, Any]) -> io.BytesIO:
    wb = Workbook()
    ws = wb.active
    ws.title = "Report"

    navy_fill = PatternFill(start_color="102D46", end_color="102D46", fill_type="solid")
    blue_fill = PatternFill(start_color="EAF4FA", end_color="EAF4FA", fill_type="solid")
    white_bold = Font(color="FFFFFF", bold=True, size=10)
    title_font = Font(color="102D46", bold=True, size=14)
    meta_font = Font(color="475569", size=9)

    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=max(len(headers), 1))
    c1 = ws.cell(row=1, column=1, value=f"{meta['hospital_name']} — {meta['title']}")
    c1.font = title_font

    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=max(len(headers), 1))
    c2 = ws.cell(
        row=2,
        column=1,
        value=f"Generated: {meta['generated_at_ist']} | Range: {meta['range_label']} | Rows: {len(rows)}",
    )
    c2.font = meta_font

    header_row = 4
    for idx, h in enumerate(headers, start=1):
        cell = ws.cell(row=header_row, column=idx, value=h)
        cell.fill = navy_fill
        cell.font = white_bold
        cell.alignment = Alignment(horizontal="left", vertical="center")

    for r_idx, row in enumerate(rows, start=header_row + 1):
        fill = blue_fill if r_idx % 2 == 0 else None
        for c_idx, h in enumerate(headers, start=1):
            val = row.get(h, "")
            if isinstance(val, str):
                val = _csv_safe(val)
            cell = ws.cell(row=r_idx, column=c_idx, value=val)
            if fill:
                cell.fill = fill

    for idx, h in enumerate(headers, start=1):
        max_len = len(str(h))
        for row in rows[:200]:
            max_len = max(max_len, len(str(row.get(h, ""))))
        ws.column_dimensions[ws.cell(row=header_row, column=idx).column_letter].width = min(max_len + 4, 42)

    out = io.BytesIO()
    wb.save(out)
    out.seek(0)
    return out


def _render_pdf(
    headers: list[str],
    rows: list[dict[str, Any]],
    summary: dict[str, Any],
    meta: dict[str, Any],
) -> io.BytesIO:
    out = io.BytesIO()
    doc = SimpleDocTemplate(
        out,
        pagesize=landscape(A4),
        leftMargin=14 * mm,
        rightMargin=14 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "CityCareTitle",
        parent=styles["Heading1"],
        fontSize=16,
        textColor=colors.HexColor("#102D46"),
        spaceAfter=4,
    )
    sub_style = ParagraphStyle(
        "CityCareSub",
        parent=styles["Normal"],
        fontSize=9,
        textColor=colors.HexColor("#475569"),
        spaceAfter=8,
    )
    cell_style = ParagraphStyle("CityCareCell", parent=styles["Normal"], fontSize=8, leading=10)
    head_style = ParagraphStyle(
        "CityCareHead",
        parent=styles["Normal"],
        fontSize=8,
        leading=10,
        textColor=colors.white,
        fontName="Helvetica-Bold",
    )

    elements = [
        Paragraph(f"{meta['hospital_name']} — {meta['title']}", title_style),
        Paragraph(
            f"Generated: {meta['generated_at_ist']} | Date Range: {meta['range_label']} | "
            f"Applied Filters: {meta['filters_label']} | Total Rows: {len(rows)}",
            sub_style,
        ),
    ]

    if summary:
        summary_items = [
            f"<b>{k.replace('_', ' ').title()}:</b> {v}"
            for k, v in summary.items()
            if v != "" and v is not None
        ]
        if summary_items:
            elements.append(Paragraph(" &nbsp;•&nbsp; ".join(summary_items), sub_style))
    elements.append(Spacer(1, 4 * mm))

    if not rows:
        elements.append(Paragraph("No records found for the selected report and filters.", styles["Normal"]))
    else:
        table_data = [[Paragraph(str(h), head_style) for h in headers]]
        for row in rows[:500]:
            table_data.append([Paragraph(str(row.get(h, "")), cell_style) for h in headers])

        avail_width = landscape(A4)[0] - 28 * mm
        col_width = avail_width / max(len(headers), 1)
        tbl = Table(table_data, colWidths=[col_width] * len(headers), repeatRows=1)
        tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#102D46")),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F7FAFC")]),
                    ("GRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#CBD5E1")),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 5),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        elements.append(tbl)
        if len(rows) > 500:
            elements.append(Spacer(1, 3 * mm))
            elements.append(
                Paragraph(
                    f"PDF preview displays the first 500 of {len(rows)} rows. Use CSV or Excel export for the full dataset.",
                    sub_style,
                )
            )

    doc.build(elements)
    out.seek(0)
    return out


@router.get("/reports/{report_type}")
def generate_analytics_report(
    report_type: str,
    range_key: str = Query(default="30d", alias="range"),
    date_from: str = Query(default=""),
    date_to: str = Query(default=""),
    department_id: str = Query(default=""),
    doctor_id: str = Query(default=""),
    status: str = Query(default=""),
    export_format: str = Query(default="json", alias="format"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=25, ge=1, le=200),
    admin: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    if export_format not in ("json", "csv", "xlsx", "pdf"):
        raise HTTPException(status_code=400, detail="Invalid export format. Use json, csv, xlsx, or pdf.")

    start, end, _, _, range_label = _resolve_date_range(range_key, date_from, date_to)
    title, headers, rows, summary = _build_report_payload(
        db, report_type, start, end, department_id, doctor_id, status
    )
    generated_at_ist = _now_ist().strftime("%Y-%m-%d %H:%M:%S IST")
    filters_parts = []
    if department_id and department_id != "all":
        filters_parts.append(f"Department={department_id}")
    if doctor_id and doctor_id != "all":
        filters_parts.append(f"Doctor={doctor_id}")
    if status and status != "all":
        filters_parts.append(f"Status={status}")
    filters_label = ", ".join(filters_parts) if filters_parts else "None"

    meta = {
        "hospital_name": _get_hospital_name(db),
        "title": title,
        "report_type": report_type,
        "generated_at_ist": generated_at_ist,
        "timezone": "Asia/Kolkata",
        "range_label": range_label,
        "date_from": start.isoformat() if start else None,
        "date_to": end.isoformat() if end else None,
        "filters_label": filters_label,
        "applied_filters": {
            "range": range_key,
            "date_from": start.isoformat() if start else "",
            "date_to": end.isoformat() if end else "",
            "department_id": department_id or "all",
            "doctor_id": doctor_id or "all",
            "status": status or "all",
        },
    }

    safe_date = _today_ist().isoformat()
    filename_base = f"citycare_{report_type}_{safe_date}"

    if export_format == "csv":
        stream = _render_csv(headers, rows, meta)
        _audit(
            db,
            admin,
            "EXPORT_REPORT",
            "report",
            report_type,
            f"format=csv rows={len(rows)} range={range_label}",
        )
        return StreamingResponse(
            stream,
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename_base}.csv"'},
        )

    if export_format == "xlsx":
        stream = _render_xlsx(headers, rows, meta)
        _audit(
            db,
            admin,
            "EXPORT_REPORT",
            "report",
            report_type,
            f"format=xlsx rows={len(rows)} range={range_label}",
        )
        return StreamingResponse(
            stream,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": f'attachment; filename="{filename_base}.xlsx"'},
        )

    if export_format == "pdf":
        stream = _render_pdf(headers, rows, summary, meta)
        _audit(
            db,
            admin,
            "EXPORT_REPORT",
            "report",
            report_type,
            f"format=pdf rows={len(rows)} range={range_label}",
        )
        return StreamingResponse(
            stream,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{filename_base}.pdf"'},
        )

    # JSON paginated preview
    total = len(rows)
    offset = (page - 1) * limit
    page_rows = rows[offset : offset + limit]

    return {
        "meta": meta,
        "summary": summary,
        "headers": headers,
        "rows": page_rows,
        "total": total,
        "page": page,
        "limit": limit,
        "total_pages": max((total + limit - 1) // limit, 1),
    }
