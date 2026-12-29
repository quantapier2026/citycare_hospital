# Shared real-time doctor availability helpers used by public APIs,
# Patient Portal endpoints, and the Maya AI Appointment Assistant.
from datetime import datetime
import json
from typing import Any
from zoneinfo import ZoneInfo
from sqlalchemy.orm import Session
from app.models.appointment import Appointment
from app.models.blocked_slot import DoctorBlockedSlot
from app.models.department import Department
from app.models.doctor import Doctor

IST = ZoneInfo("Asia/Kolkata")


def _slot_to_minutes(slot: str) -> int | None:
    """Converts a slot label like '09:30 AM' into minutes since midnight."""
    try:
        t = datetime.strptime(slot.strip().upper(), "%I:%M %p")
        return t.hour * 60 + t.minute
    except ValueError:
        return None


def _is_doctor_working_day(doctor: Doctor, target_date: datetime.date) -> bool:
    """Checks whether the requested date's weekday matches the doctor's schedule."""
    try:
        days: list[str] = json.loads(doctor.available_days_json or "[]")
    except (ValueError, TypeError):
        return True
    if not days:
        return True
    weekday_short = target_date.strftime("%a").lower()[:3]  # e.g. 'mon', 'fri'
    return any(str(d).strip().lower().startswith(weekday_short) for d in days)


def compute_doctor_availability(
    db: Session,
    doctor: Doctor,
    date_str: str,
    exclude_appointment_id: str | None = None,
) -> dict[str, Any]:
    """Computes real-time available and booked slots for a doctor on a date (IST).

    Checks:
    - Date format and not in the past (Asia/Kolkata)
    - Doctor's `is_available` status
    - Doctor's working days (`available_days_json`)
    - Full-day and per-slot admin blocks (`DoctorBlockedSlot`)
    - Already-booked non-cancelled appointments (`Appointment`)
    - Past time slots when checking today (IST)
    """
    try:
        parsed_date = datetime.strptime(date_str, "%Y-%m-%d").date()
    except ValueError:
        return {"error": "Invalid date format. Use YYYY-MM-DD.", "status_code": 400}

    now_ist = datetime.now(IST)
    today_ist = now_ist.date()
    if parsed_date < today_ist:
        return {"error": "Cannot check slots for a past date (Asia/Kolkata).", "status_code": 400}

    dept = db.query(Department).filter(Department.id == doctor.department_id).first()
    dept_name = dept.name if dept else ""
    base = {
        "doctor_id": doctor.id,
        "doctor_name": doctor.name,
        "department_id": doctor.department_id,
        "department_name": dept_name,
        "specialty": doctor.specialty,
        "consultation_fee": doctor.consultation_fee,
        "consultation_room": doctor.consultation_room or "Main OPD Block",
        "appointment_date": date_str,
        "date": date_str,
        "available_days": json.loads(doctor.available_days_json or "[]"),
    }

    if not doctor.is_available:
        return {
            **base,
            "is_working_day": False,
            "is_on_leave": False,
            "reason": f"{doctor.name} is currently unavailable for appointments.",
            "available_slots": [],
            "booked_slots": [],
            "blocked_slots": [],
        }

    if not _is_doctor_working_day(doctor, parsed_date):
        weekday_full = parsed_date.strftime("%A")
        return {
            **base,
            "is_working_day": False,
            "is_on_leave": False,
            "reason": f"{doctor.name} does not consult on {weekday_full}s. Working days: {', '.join(base['available_days'])}.",
            "available_slots": [],
            "booked_slots": [],
            "blocked_slots": [],
        }

    try:
        all_slots: list[str] = json.loads(doctor.available_slots_json or "[]")
    except (ValueError, TypeError):
        all_slots = []

    booked_q = db.query(Appointment.appointment_time).filter(
        Appointment.doctor_id == doctor.id,
        Appointment.appointment_date == date_str,
        Appointment.status != "cancelled",
    )
    if exclude_appointment_id:
        booked_q = booked_q.filter(Appointment.id != exclude_appointment_id)
    booked_slots = [r[0] for r in booked_q.all()]

    blocks = (
        db.query(DoctorBlockedSlot)
        .filter(
            DoctorBlockedSlot.doctor_id == doctor.id,
            DoctorBlockedSlot.blocked_date == date_str,
        )
        .all()
    )
    if any(b.blocked_time is None for b in blocks):
        return {
            **base,
            "is_working_day": True,
            "is_on_leave": True,
            "reason": f"{doctor.name} is on leave / blocked on {date_str}.",
            "available_slots": [],
            "booked_slots": booked_slots,
            "blocked_slots": all_slots,
        }

    blocked_times = {b.blocked_time for b in blocks if b.blocked_time}
    booked_set = set(booked_slots)

    now_minutes = now_ist.hour * 60 + now_ist.minute
    available_slots: list[str] = []
    for slot in all_slots:
        if slot in booked_set or slot in blocked_times:
            continue
        if parsed_date == today_ist:
            slot_min = _slot_to_minutes(slot)
            if slot_min is not None and slot_min <= now_minutes + 15:
                continue
        available_slots.append(slot)

    reason = None
    if not available_slots:
        reason = f"All slots for {doctor.name} on {date_str} are booked or have passed."

    return {
        **base,
        "is_working_day": True,
        "is_on_leave": False,
        "reason": reason,
        "available_slots": available_slots,
        "booked_slots": booked_slots,
        "blocked_slots": sorted(blocked_times),
    }


def validate_slot_bookable(
    db: Session,
    doctor: Doctor,
    date_str: str,
    time_str: str,
    exclude_appointment_id: str | None = None,
) -> str | None:
    """Validates that a specific doctor/date/time slot is genuinely bookable right now.

    Returns an error message string if unavailable, or None if valid.
    """
    info = compute_doctor_availability(db, doctor, date_str, exclude_appointment_id=exclude_appointment_id)
    if "error" in info:
        return info["error"]
    if not doctor.is_available:
        return f"{doctor.name} is currently unavailable."
    if not info.get("is_working_day"):
        return info.get("reason") or f"{doctor.name} is not available on {date_str}."
    if info.get("is_on_leave"):
        return info.get("reason") or f"{doctor.name} is on leave on {date_str}."

    all_slots: list[str] = json.loads(doctor.available_slots_json or "[]")
    if time_str not in all_slots:
        return "Selected time slot is not in doctor's schedule."
    if time_str in info.get("blocked_slots", []):
        return "Selected time slot has been blocked by the hospital."
    if time_str in info.get("booked_slots", []):
        return "This time slot is already booked. Please choose another slot."
    if time_str not in info.get("available_slots", []):
        return "This time slot is no longer available. Please choose another slot."
    return None
