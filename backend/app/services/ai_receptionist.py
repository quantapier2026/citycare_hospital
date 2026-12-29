from datetime import datetime, timedelta
import json
import logging
import os
import re
import secrets
from typing import Any
from zoneinfo import ZoneInfo

try:
    from google import genai
    from google.genai import types
except ImportError:
    genai = None  # type: ignore[assignment]
    types = None  # type: ignore[assignment]
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.models.appointment import Appointment
from app.models.department import Department
from app.models.doctor import Doctor
from app.models.hms import HospitalSettings
from app.models.patient import Patient, PatientAuditLog, PatientNotification
from app.schemas.appointment import AppointmentCreate
from app.services.availability import compute_doctor_availability, validate_slot_bookable
from app.services.email_service import safe_send_appointment_email

logger = logging.getLogger(__name__)
IST = ZoneInfo("Asia/Kolkata")

# In-memory session store scoped per (patient_id or "anon") + session_id
# to prevent conversation history leakage between users.
_SESSIONS: dict[str, dict[str, Any]] = {}

WEEKDAYS = {
    "monday": 0,
    "mon": 0,
    "tuesday": 1,
    "tue": 1,
    "wednesday": 2,
    "wed": 2,
    "thursday": 3,
    "thu": 3,
    "friday": 4,
    "fri": 4,
    "saturday": 5,
    "sat": 5,
    "sunday": 6,
    "sun": 6,
}

DEPT_KEYWORDS: dict[str, list[str]] = {
    "cardiology": ["cardio", "cardiologist", "heart", "bp", "blood pressure", "hypertension", "arrhythmia", "vascular"],
    "neurology": ["neuro", "neurologist", "brain", "migraine", "headache", "nerve", "epilepsy", "stroke", "spine"],
    "orthopaedics": ["ortho", "orthopaedic", "orthopedic", "bone", "joint", "knee", "back pain", "fracture", "arthritis", "sports injury"],
    "dermatology": ["derma", "dermatologist", "skin", "rash", "acne", "eczema", "psoriasis", "hair", "scalp"],
    "paediatrics": ["paed", "pediatric", "paediatrician", "pediatrician", "child", "baby", "infant", "kid", "immunization"],
    "general medicine": ["general", "fever", "cold", "cough", "diabetes", "thyroid", "physician", "checkup", "check-up", "primary care"],
    "gynaecology": ["gynae", "gynec", "gynaecologist", "gynecologist", "women", "pregnancy", "maternity", "pcos", "antenatal"],
    "dentistry": ["dent", "dentist", "tooth", "teeth", "smile", "root canal", "aligner", "braces", "dental"],
}

KNOWN_LANGUAGES = ["english", "hindi", "kannada", "tamil", "telugu", "malayalam", "marathi", "bengali", "gujarati", "punjabi"]


def _session_key(session_id: str, patient: Patient | None) -> str:
    owner = patient.id if patient else "anon"
    return f"{owner}:{session_id}"


def _get_session(session_id: str, patient: Patient | None = None) -> dict[str, Any]:
    key = _session_key(session_id, patient)
    if key not in _SESSIONS:
        _SESSIONS[key] = {
            "history": [],
            "demo_state": {
                "step": "idle",
                "doctor_id": None,
                "doctor_name": None,
                "department_id": None,
                "department_name": None,
                "consultation_fee": None,
                "date": None,
                "time": None,
                "patient_name": None,
                "phone": None,
                "email": None,
                "appointment_id": None,
                "old_date": None,
                "old_time": None,
            },
        }
    return _SESSIONS[key]


def _reset_demo_state(st: dict[str, Any]) -> None:
    for k in list(st.keys()):
        st[k] = "idle" if k == "step" else None


def _log_patient_audit(
    db: Session,
    patient_id: str | None,
    action: str,
    target_id: str,
    details: str,
) -> None:
    if not patient_id:
        return
    try:
        db.add(
            PatientAuditLog(
                patient_id=patient_id,
                action=action,
                target_type="appointment",
                target_id=target_id,
                details=details[:400],
                ip_address="ai-assistant",
            )
        )
        db.commit()
    except Exception:
        db.rollback()


def _create_patient_notif(
    db: Session,
    patient_id: str | None,
    notif_type: str,
    title: str,
    message: str,
    appointment_id: str,
) -> None:
    if not patient_id:
        return
    try:
        pat = db.query(Patient).filter(Patient.id == patient_id).first()
        if pat and not pat.in_app_notifications_enabled:
            return
        db.add(
            PatientNotification(
                patient_id=patient_id,
                appointment_id=appointment_id,
                notification_type=notif_type,
                title=title,
                message=message,
                is_read=False,
            )
        )
        db.commit()
    except Exception:
        db.rollback()


def _serialize_doctor(d: Doctor, available_slots_preview: list[str] | None = None) -> dict[str, Any]:
    return {
        "id": d.id,
        "name": d.name,
        "department_id": d.department_id,
        "department_name": d.department.name if d.department else "",
        "specialty": d.specialty,
        "qualification": d.qualification,
        "experience_years": d.experience_years,
        "consultation_fee": d.consultation_fee,
        "is_available": d.is_available,
        "languages": json.loads(d.languages_json or "[]"),
        "consultation_room": d.consultation_room or "Main OPD Block",
        "profile_image": d.profile_image,
        "profile_url": f"/doctors/{d.id}",
        "available_days": json.loads(d.available_days_json or "[]"),
        "available_slots_preview": available_slots_preview if available_slots_preview is not None else [],
    }


def _next_available_date_for_doctor(db: Session, doctor: Doctor, start_date: datetime.date | None = None) -> str | None:
    base = start_date or datetime.now(IST).date()
    for offset in range(0, 14):
        cand = (base + timedelta(days=offset)).isoformat()
        info = compute_doctor_availability(db, doctor, cand)
        if info.get("available_slots"):
            return cand
    return None


def _parse_date_from_text(text: str) -> str | None:
    q = text.lower()
    today = datetime.now(IST).date()

    iso_m = re.search(r"\b(\d{4}-\d{2}-\d{2})\b", text)
    if iso_m:
        return iso_m.group(1)

    dmy_m = re.search(r"\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b", text)
    if dmy_m:
        day_n, mon_n, yr_n = int(dmy_m.group(1)), int(dmy_m.group(2)), int(dmy_m.group(3))
        try:
            return datetime(yr_n, mon_n, day_n).date().isoformat()
        except ValueError:
            return None

    if "day after tomorrow" in q:
        return (today + timedelta(days=2)).isoformat()
    if "tomorrow" in q:
        return (today + timedelta(days=1)).isoformat()
    if "today" in q:
        return today.isoformat()

    for name, wd in WEEKDAYS.items():
        if re.search(rf"\b(?:this|next|on)?\s*{name}\b", q):
            days_ahead = (wd - today.weekday()) % 7
            if f"next {name}" in q and days_ahead == 0:
                days_ahead = 7
            elif days_ahead == 0 and f"this {name}" not in q and f"on {name}" not in q:
                days_ahead = 7
            return (today + timedelta(days=days_ahead)).isoformat()

    return None


def _parse_time_from_text(text: str) -> str | None:
    m = re.search(r"\b(\d{1,2}:\d{2}\s*(?:AM|PM))\b", text, re.IGNORECASE)
    if not m:
        return None
    raw = re.sub(r"\s+", " ", m.group(1).strip().upper())
    try:
        dt = datetime.strptime(raw, "%I:%M %p")
        return dt.strftime("%I:%M %p")
    except ValueError:
        return None


def _parse_time_period(text: str) -> str | None:
    q = text.lower()
    if "morning" in q:
        return "morning"
    if "afternoon" in q:
        return "afternoon"
    if "evening" in q:
        return "evening"
    return None


def _filter_slots_by_period(slots: list[str], period: str | None) -> list[str]:
    if not period:
        return slots
    filtered = []
    for s in slots:
        try:
            hr = datetime.strptime(s, "%I:%M %p").hour
        except ValueError:
            continue
        if period == "morning" and hr < 12:
            filtered.append(s)
        elif period == "afternoon" and 12 <= hr < 17:
            filtered.append(s)
        elif period == "evening" and hr >= 17:
            filtered.append(s)
    return filtered


def _extract_language(text: str) -> str | None:
    q = text.lower()
    for lang in KNOWN_LANGUAGES:
        if re.search(rf"\b{lang}\b", q):
            return lang.title()
    return None


def _extract_max_fee(text: str) -> int | None:
    m = re.search(r"(?:under|below|max|less than|<=?)\s*(?:₹|rs\.?|inr)?\s*(\d{3,5})", text, re.IGNORECASE)
    if m:
        return int(m.group(1))
    return None


def _extract_department(text: str) -> str | None:
    q = text.lower()
    for dept_name, kws in DEPT_KEYWORDS.items():
        if any(re.search(rf"\b{re.escape(kw)}\b", q) if len(kw) <= 3 else kw in q for kw in kws):
            return dept_name
    return None


def _match_doctor_by_name(all_docs: list[Doctor], text: str) -> Doctor | None:
    q = text.lower()
    # Exact ID match
    for d in all_docs:
        if d.id.lower() in q:
            return d
    # Exact name match without "Dr."
    for d in all_docs:
        clean = d.name.lower().replace("dr.", "").strip()
        if clean and clean in q:
            return d
    # Partial surname/first-name match when user writes "dr. <name>"
    dr_m = re.search(r"\bdr\.?\s+([a-z]{3,})", q)
    if dr_m:
        token = dr_m.group(1)
        for d in all_docs:
            parts = d.name.lower().replace("dr.", "").split()
            if token in parts:
                return d
    return None


# ---------------------------------------------------------------------------
# Structured Backend Tool Functions (used by BOTH Gemini & Demo Mode)
# ---------------------------------------------------------------------------


def tool_get_departments(db: Session) -> list[dict[str, Any]]:
    depts = db.query(Department).order_by(Department.name).all()
    return [
        {
            "id": d.id,
            "name": d.name,
            "tagline": d.tagline,
            "head_doctor": d.head_doctor,
        }
        for d in depts
    ]


def tool_search_doctors(
    db: Session,
    department: str | None = None,
    search: str | None = None,
    language: str | None = None,
    max_fee: int | None = None,
    min_experience: int | None = None,
    date: str | None = None,
    include_unavailable: bool = False,
) -> list[dict[str, Any]]:
    query = db.query(Doctor).options(joinedload(Doctor.department))
    if not include_unavailable:
        query = query.filter(Doctor.is_available == True)  # noqa: E712
    doctors = query.order_by(Doctor.name).all()

    if department:
        dep_q = department.strip().lower()
        doctors = [
            d
            for d in doctors
            if d.department_id.lower() == dep_q
            or (d.department and dep_q in d.department.name.lower())
        ]
    if search:
        s_q = search.strip().lower()
        doctors = [
            d
            for d in doctors
            if s_q in d.name.lower()
            or s_q in d.specialty.lower()
            or s_q in d.qualification.lower()
            or (d.department and s_q in d.department.name.lower())
        ]
    if language:
        l_q = language.strip().lower()
        doctors = [
            d for d in doctors if any(l_q in str(lang).lower() for lang in json.loads(d.languages_json or "[]"))
        ]
    if max_fee is not None:
        doctors = [d for d in doctors if d.consultation_fee <= max_fee]
    if min_experience is not None:
        doctors = [d for d in doctors if d.experience_years >= min_experience]

    results = []
    for d in doctors:
        preview: list[str] = []
        if date:
            avail = compute_doctor_availability(db, d, date)
            if "error" not in avail:
                preview = avail.get("available_slots", [])[:4]
                if not preview:
                    continue
        results.append(_serialize_doctor(d, preview))
    return results


# Alias for backward compatibility
tool_get_doctors = tool_search_doctors


def tool_recommend_doctors(
    db: Session,
    department: str | None = None,
    preference_date: str | None = None,
    language: str | None = None,
    max_fee: int | None = None,
    limit: int = 5,
) -> list[dict[str, Any]]:
    """Non-diagnostic recommendation engine ranking real DB doctors by department,
    availability on the requested date, languages spoken, fee, and experience."""
    query = db.query(Doctor).options(joinedload(Doctor.department)).filter(Doctor.is_available == True)  # noqa: E712
    doctors = query.all()

    if department:
        dep_q = department.strip().lower()
        doctors = [
            d
            for d in doctors
            if d.department_id.lower() == dep_q
            or (d.department and dep_q in d.department.name.lower())
        ]
    if max_fee is not None:
        doctors = [d for d in doctors if d.consultation_fee <= max_fee]

    scored: list[tuple[tuple[int, int, int, int], dict[str, Any]]] = []
    for d in doctors:
        langs = json.loads(d.languages_json or "[]")
        lang_match = 1 if (language and any(language.lower() in str(x).lower() for x in langs)) else 0
        slots_preview: list[str] = []
        has_slots = 0
        if preference_date:
            avail = compute_doctor_availability(db, d, preference_date)
            if "error" not in avail:
                slots_preview = avail.get("available_slots", [])[:4]
                has_slots = 1 if slots_preview else 0
        else:
            next_date = _next_available_date_for_doctor(db, d)
            if next_date:
                avail = compute_doctor_availability(db, d, next_date)
                slots_preview = avail.get("available_slots", [])[:3]
                has_slots = 1 if slots_preview else 0

        score = (has_slots, lang_match, d.experience_years, -d.consultation_fee)
        scored.append((score, _serialize_doctor(d, slots_preview)))

    scored.sort(key=lambda item: item[0], reverse=True)
    return [item[1] for item in scored[:limit]]


def tool_get_doctor_details(db: Session, doctor_id: str) -> dict[str, Any]:
    d = db.query(Doctor).options(joinedload(Doctor.department)).filter(Doctor.id == doctor_id).first()
    if not d:
        return {"error": "Doctor not found"}
    return {
        **_serialize_doctor(d),
        "bio": d.bio,
        "available_slots": json.loads(d.available_slots_json or "[]"),
    }


def tool_get_doctor_availability(db: Session, doctor_id: str, date: str) -> dict[str, Any]:
    d = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not d:
        return {"error": "Doctor not found"}
    return compute_doctor_availability(db, d, date)


# Alias for backward compatibility
tool_check_available_slots = tool_get_doctor_availability


def tool_create_appointment(
    db: Session,
    patient_name: str,
    phone: str,
    email: str,
    doctor_id: str,
    date: str,
    time: str,
    current_patient: Patient | None = None,
) -> dict[str, Any]:
    doctor = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doctor:
        return {"error": "Doctor not found"}
    if not doctor.is_available:
        return {"error": f"{doctor.name} is currently unavailable for appointments."}

    try:
        validated = AppointmentCreate(
            patient_name=patient_name,
            phone=phone,
            email=email,
            doctor_id=doctor.id,
            department_id=doctor.department_id,
            appointment_date=date,
            appointment_time=time,
            consent_given=True,
        )
    except Exception as exc:
        return {"error": f"Validation error: {exc}"}

    # Revalidate real-time availability immediately before committing
    slot_err = validate_slot_bookable(db, doctor, validated.appointment_date, validated.appointment_time)
    if slot_err:
        return {"error": slot_err}

    # Prevent duplicate booking for the same doctor and date
    duplicate = (
        db.query(Appointment)
        .filter(
            Appointment.doctor_id == doctor.id,
            Appointment.appointment_date == validated.appointment_date,
            Appointment.status != "cancelled",
            (Appointment.phone == validated.phone) | (Appointment.email == validated.email),
        )
        .first()
    )
    if duplicate:
        return {
            "error": f"You already have an active appointment ({duplicate.id}) with {doctor.name} on {validated.appointment_date}."
        }

    appt_id = f"CC-{validated.appointment_date.replace('-', '')}-{secrets.token_hex(2).upper()}"
    appt = Appointment(
        id=appt_id,
        patient_name=validated.patient_name,
        phone=validated.phone,
        email=validated.email,
        doctor_id=doctor.id,
        department_id=doctor.department_id,
        appointment_date=validated.appointment_date,
        appointment_time=validated.appointment_time,
        patient_id=current_patient.id if current_patient else None,
        booking_source="chatbot",
        status="confirmed",
    )
    try:
        db.add(appt)
        db.commit()
        db.refresh(appt)
    except IntegrityError:
        db.rollback()
        return {"error": "This slot was just booked by another patient. Please pick another time."}

    dept = db.query(Department).filter(Department.id == doctor.department_id).first()
    dept_name = dept.name if dept else ""

    email_sent, email_err = safe_send_appointment_email(db, appt, "confirmation")
    _create_patient_notif(
        db,
        current_patient.id if current_patient else None,
        "booking",
        f"Appointment Confirmed ({appt.id})",
        f"Booked with {doctor.name} ({dept_name}) on {appt.appointment_date} at {appt.appointment_time} (IST).",
        appt.id,
    )
    _log_patient_audit(
        db,
        current_patient.id if current_patient else None,
        "APPOINTMENT_BOOKED_AI",
        appt.id,
        f"AI booked {doctor.id} on {appt.appointment_date} {appt.appointment_time}",
    )

    return {
        "id": appt.id,
        "patient_name": appt.patient_name,
        "phone": appt.phone,
        "email": appt.email,
        "doctor_id": doctor.id,
        "doctor_name": doctor.name,
        "department_name": dept_name,
        "consultation_room": doctor.consultation_room or "Main OPD Block",
        "appointment_date": appt.appointment_date,
        "appointment_time": appt.appointment_time,
        "consultation_fee": doctor.consultation_fee,
        "status": appt.status,
        "email_notification_sent": email_sent,
        "email_notification_note": email_err,
    }


def tool_get_patient_appointments(
    db: Session,
    current_patient: Patient | None,
    upcoming_only: bool = False,
) -> dict[str, Any]:
    if not current_patient:
        return {
            "error": "Please log in to the Patient Portal to view or manage your private appointments.",
            "auth_required": True,
        }

    appts = (
        db.query(Appointment)
        .filter(Appointment.patient_id == current_patient.id)
        .order_by(Appointment.appointment_date.asc(), Appointment.appointment_time.asc())
        .all()
    )
    today_ist = datetime.now(IST).date()
    doctors = {d.id: d for d in db.query(Doctor).all()}
    depts = {d.id: d for d in db.query(Department).all()}

    items = []
    for a in appts:
        try:
            a_date = datetime.strptime(a.appointment_date, "%Y-%m-%d").date()
        except ValueError:
            a_date = today_ist
        is_upcoming = a.status in ("confirmed", "pending") and a_date >= today_ist
        if upcoming_only and not is_upcoming:
            continue
        doc = doctors.get(a.doctor_id)
        dept = depts.get(a.department_id)
        items.append(
            {
                "id": a.id,
                "doctor_id": a.doctor_id,
                "doctor_name": doc.name if doc else "Specialist",
                "department_name": dept.name if dept else "",
                "consultation_fee": doc.consultation_fee if doc else 0,
                "consultation_room": doc.consultation_room if doc else "Main OPD Block",
                "appointment_date": a.appointment_date,
                "appointment_time": a.appointment_time,
                "status": a.status,
                "can_cancel": is_upcoming,
                "can_reschedule": is_upcoming,
            }
        )
    return {"appointments": items}


def tool_get_appointment(
    db: Session,
    appointment_id: str,
    current_patient: Patient | None = None,
) -> dict[str, Any]:
    appt = db.query(Appointment).filter(Appointment.id == appointment_id.strip().upper()).first()
    if not appt:
        return {"error": "Appointment not found"}
    # Protect against revealing another patient's appointment details to a logged-in user
    if current_patient and appt.patient_id and appt.patient_id != current_patient.id:
        return {"error": "Appointment not found"}
    doc = db.query(Doctor).filter(Doctor.id == appt.doctor_id).first()
    dept = db.query(Department).filter(Department.id == appt.department_id).first()
    return {
        "id": appt.id,
        "patient_name": appt.patient_name,
        "doctor_id": appt.doctor_id,
        "doctor_name": doc.name if doc else "",
        "department_name": dept.name if dept else "",
        "consultation_fee": doc.consultation_fee if doc else 0,
        "appointment_date": appt.appointment_date,
        "appointment_time": appt.appointment_time,
        "status": appt.status,
    }


def tool_reschedule_appointment(
    db: Session,
    appointment_id: str,
    new_date: str,
    new_time: str,
    current_patient: Patient | None = None,
) -> dict[str, Any]:
    if not current_patient:
        return {
            "error": "Authentication required. Please log in to the Patient Portal to reschedule an appointment.",
            "auth_required": True,
        }

    appt = (
        db.query(Appointment)
        .filter(
            Appointment.id == appointment_id.strip().upper(),
            Appointment.patient_id == current_patient.id,
        )
        .first()
    )
    if not appt:
        return {"error": "Appointment not found or you are not authorized to modify it."}
    if appt.status not in ("confirmed", "pending"):
        return {"error": "Only upcoming confirmed or pending appointments can be rescheduled."}

    old_date, old_time = appt.appointment_date, appt.appointment_time
    if old_date == new_date and old_time == new_time:
        return {"error": "Please select a different date or time slot to reschedule."}

    doctor = db.query(Doctor).filter(Doctor.id == appt.doctor_id).first()
    if not doctor:
        return {"error": "Doctor not found."}

    slot_err = validate_slot_bookable(db, doctor, new_date, new_time, exclude_appointment_id=appt.id)
    if slot_err:
        return {"error": slot_err}

    appt.appointment_date = new_date
    appt.appointment_time = new_time
    appt.status = "confirmed"
    try:
        db.commit()
        db.refresh(appt)
    except IntegrityError:
        db.rollback()
        return {"error": "The selected slot was just booked by another patient. Please pick another time."}

    dept = db.query(Department).filter(Department.id == appt.department_id).first()
    dept_name = dept.name if dept else ""
    email_sent, email_err = safe_send_appointment_email(db, appt, "reschedule")
    _create_patient_notif(
        db,
        current_patient.id,
        "reschedule",
        f"Appointment Rescheduled ({appt.id})",
        f"Moved from {old_date} {old_time} to {new_date} at {new_time} (IST) with {doctor.name}.",
        appt.id,
    )
    _log_patient_audit(
        db,
        current_patient.id,
        "APPOINTMENT_RESCHEDULED_AI",
        appt.id,
        f"AI rescheduled from {old_date} {old_time} to {new_date} {new_time}",
    )

    return {
        "id": appt.id,
        "doctor_id": doctor.id,
        "doctor_name": doctor.name,
        "department_name": dept_name,
        "consultation_fee": doctor.consultation_fee,
        "old_date": old_date,
        "old_time": old_time,
        "appointment_date": appt.appointment_date,
        "appointment_time": appt.appointment_time,
        "status": appt.status,
        "email_notification_sent": email_sent,
        "email_notification_note": email_err,
    }


def tool_cancel_appointment(
    db: Session,
    appointment_id: str,
    verification_details: str = "",
    current_patient: Patient | None = None,
) -> dict[str, Any]:
    appt = db.query(Appointment).filter(Appointment.id == appointment_id.strip().upper()).first()
    if not appt:
        return {"error": "Appointment not found"}
    if appt.status == "cancelled":
        return {"error": "Appointment is already cancelled"}
    if appt.status == "completed":
        return {"error": "Completed appointments cannot be cancelled"}

    # Ownership check: authenticated patient match OR matching email/phone verification
    authorized = False
    if current_patient and appt.patient_id == current_patient.id:
        authorized = True
    elif current_patient and appt.patient_id and appt.patient_id != current_patient.id:
        return {"error": "Appointment not found or you are not authorized to cancel it."}
    elif verification_details.strip():
        ver = verification_details.strip().lower()
        ver_digits = re.sub(r"\D", "", ver)
        appt_digits = re.sub(r"\D", "", appt.phone)
        phone_match = len(ver_digits) >= 10 and ver_digits[-10:] == appt_digits[-10:]
        if ver == appt.email.lower() or phone_match:
            authorized = True

    if not authorized:
        return {
            "error": "Verification failed. Please log in to the Patient Portal or provide the registered phone number / email matching this appointment."
        }

    # Soft-cancel only (never permanently delete appointment record)
    appt.status = "cancelled"
    db.commit()
    db.refresh(appt)

    doc = db.query(Doctor).filter(Doctor.id == appt.doctor_id).first()
    dept = db.query(Department).filter(Department.id == appt.department_id).first()
    email_sent, email_err = safe_send_appointment_email(db, appt, "cancellation")
    _create_patient_notif(
        db,
        current_patient.id if current_patient else appt.patient_id,
        "cancellation",
        f"Appointment Cancelled ({appt.id})",
        f"Your appointment with {doc.name if doc else 'your doctor'} on {appt.appointment_date} at {appt.appointment_time} has been cancelled.",
        appt.id,
    )
    _log_patient_audit(
        db,
        current_patient.id if current_patient else None,
        "APPOINTMENT_CANCELLED_AI",
        appt.id,
        "AI cancelled appointment (soft-cancel)",
    )

    return {
        "id": appt.id,
        "doctor_name": doc.name if doc else "",
        "department_name": dept.name if dept else "",
        "appointment_date": appt.appointment_date,
        "appointment_time": appt.appointment_time,
        "status": "cancelled",
        "message": f"Appointment {appt.id} has been cancelled and the slot has been released.",
        "email_notification_sent": email_sent,
        "email_notification_note": email_err,
    }


# ---------------------------------------------------------------------------
# Gemini API Tool Definitions & Runner
# ---------------------------------------------------------------------------


def _build_gemini_tools():
    return types.Tool(
        function_declarations=[
            types.FunctionDeclaration(
                name="get_departments",
                description="List all hospital departments at CityCare Hospital.",
                parameters={"type": "OBJECT", "properties": {}},
            ),
            types.FunctionDeclaration(
                name="search_doctors",
                description="Search available doctors by department, keyword (name/specialization), language, max consultation fee, or available date.",
                parameters={
                    "type": "OBJECT",
                    "properties": {
                        "department": {"type": "STRING", "description": "Department name or ID"},
                        "search": {"type": "STRING", "description": "Name or specialization keyword"},
                        "language": {"type": "STRING", "description": "Language spoken, e.g. Hindi, English"},
                        "max_fee": {"type": "INTEGER", "description": "Maximum consultation fee in INR"},
                        "min_experience": {"type": "INTEGER", "description": "Minimum years of experience"},
                        "date": {"type": "STRING", "description": "Optional YYYY-MM-DD date to filter available doctors"},
                    },
                },
            ),
            types.FunctionDeclaration(
                name="recommend_doctors",
                description="Recommend real CityCare doctors based on department and scheduling preferences (non-diagnostic).",
                parameters={
                    "type": "OBJECT",
                    "properties": {
                        "department": {"type": "STRING"},
                        "preference_date": {"type": "STRING", "description": "Optional YYYY-MM-DD"},
                        "language": {"type": "STRING"},
                        "max_fee": {"type": "INTEGER"},
                    },
                },
            ),
            types.FunctionDeclaration(
                name="get_doctor_details",
                description="Get full details for a specific doctor by doctor_id.",
                parameters={
                    "type": "OBJECT",
                    "properties": {"doctor_id": {"type": "STRING"}},
                    "required": ["doctor_id"],
                },
            ),
            types.FunctionDeclaration(
                name="get_doctor_availability",
                description="Check real-time available appointment slots for a doctor on a given YYYY-MM-DD date (IST), respecting working days, leave, blocks, and booked slots.",
                parameters={
                    "type": "OBJECT",
                    "properties": {
                        "doctor_id": {"type": "STRING"},
                        "date": {"type": "STRING", "description": "YYYY-MM-DD"},
                    },
                    "required": ["doctor_id", "date"],
                },
            ),
            types.FunctionDeclaration(
                name="create_appointment",
                description="Book an appointment ONLY after the patient has explicitly confirmed the booking summary.",
                parameters={
                    "type": "OBJECT",
                    "properties": {
                        "patient_name": {"type": "STRING"},
                        "phone": {"type": "STRING"},
                        "email": {"type": "STRING"},
                        "doctor_id": {"type": "STRING"},
                        "date": {"type": "STRING", "description": "YYYY-MM-DD"},
                        "time": {"type": "STRING", "description": "e.g. 09:30 AM"},
                    },
                    "required": ["patient_name", "phone", "email", "doctor_id", "date", "time"],
                },
            ),
            types.FunctionDeclaration(
                name="get_patient_appointments",
                description="List the currently authenticated patient's appointments. Requires patient login.",
                parameters={
                    "type": "OBJECT",
                    "properties": {
                        "upcoming_only": {"type": "BOOLEAN"},
                    },
                },
            ),
            types.FunctionDeclaration(
                name="get_appointment",
                description="Look up an existing appointment by its Appointment ID (e.g. CC-20261226-ABCD).",
                parameters={
                    "type": "OBJECT",
                    "properties": {"appointment_id": {"type": "STRING"}},
                    "required": ["appointment_id"],
                },
            ),
            types.FunctionDeclaration(
                name="reschedule_appointment",
                description="Reschedule an authenticated patient's appointment ONLY after explicit confirmation.",
                parameters={
                    "type": "OBJECT",
                    "properties": {
                        "appointment_id": {"type": "STRING"},
                        "new_date": {"type": "STRING", "description": "YYYY-MM-DD"},
                        "new_time": {"type": "STRING", "description": "e.g. 10:30 AM"},
                    },
                    "required": ["appointment_id", "new_date", "new_time"],
                },
            ),
            types.FunctionDeclaration(
                name="cancel_appointment",
                description="Cancel an appointment (soft-cancel) ONLY after explicit confirmation and ownership verification.",
                parameters={
                    "type": "OBJECT",
                    "properties": {
                        "appointment_id": {"type": "STRING"},
                        "verification_details": {
                            "type": "STRING",
                            "description": "Registered phone or email (optional if patient is authenticated)",
                        },
                    },
                    "required": ["appointment_id"],
                },
            ),
        ]
    )


SYSTEM_PROMPT = """You are Maya, the AI Appointment Assistant at CityCare Hospital.
STRICT RULES:
1. Never diagnose medical conditions or prescribe medication. Suggest relevant departments only for scheduling purposes.
2. For urgent/life-threatening symptoms (chest pain, severe bleeding, breathing difficulty), immediately advise calling +91 80 4567 8911 or visiting Emergency.
3. Never invent doctor details, fees, available slots, or appointment IDs. ALWAYS use tools.
4. Use Asia/Kolkata (IST) dates. Never assume missing dates, times, or doctor preferences—ask follow-up questions.
5. Before calling create_appointment, reschedule_appointment, or cancel_appointment, present a clear summary and wait for explicit patient confirmation.
6. Never expose another patient's data or ask for unnecessary medical history.
7. Only confirm that an action succeeded after the backend tool returns a successful result without an error field."""


def _execute_tool(
    db: Session,
    name: str,
    args: dict[str, Any],
    current_patient: Patient | None,
) -> tuple[Any, str | None, Any | None]:
    if name == "get_departments":
        return tool_get_departments(db), None, None
    if name in ("search_doctors", "get_doctors"):
        docs = tool_search_doctors(
            db,
            department=args.get("department"),
            search=args.get("search"),
            language=args.get("language"),
            max_fee=args.get("max_fee"),
            min_experience=args.get("min_experience"),
            date=args.get("date"),
        )
        return docs, "doctors" if docs else None, docs if docs else None
    if name == "recommend_doctors":
        docs = tool_recommend_doctors(
            db,
            department=args.get("department"),
            preference_date=args.get("preference_date"),
            language=args.get("language"),
            max_fee=args.get("max_fee"),
        )
        return docs, "doctors" if docs else None, docs if docs else None
    if name == "get_doctor_details":
        return tool_get_doctor_details(db, args["doctor_id"]), None, None
    if name in ("get_doctor_availability", "check_available_slots"):
        res = tool_get_doctor_availability(db, args["doctor_id"], args["date"])
        if "error" not in res:
            return res, "slots", res
        return res, None, None
    if name == "create_appointment":
        res = tool_create_appointment(
            db,
            args["patient_name"],
            args["phone"],
            args["email"],
            args["doctor_id"],
            args["date"],
            args["time"],
            current_patient=current_patient,
        )
        if "error" not in res:
            return res, "confirmation", res
        return res, None, None
    if name == "get_patient_appointments":
        res = tool_get_patient_appointments(db, current_patient, bool(args.get("upcoming_only", False)))
        if res.get("auth_required"):
            return res, "auth_required", res
        if "appointments" in res:
            return res, "my_appointments", res["appointments"]
        return res, None, None
    if name == "get_appointment":
        res = tool_get_appointment(db, args["appointment_id"], current_patient=current_patient)
        if "error" not in res:
            return res, "appointment", res
        return res, None, None
    if name == "reschedule_appointment":
        res = tool_reschedule_appointment(
            db,
            args["appointment_id"],
            args["new_date"],
            args["new_time"],
            current_patient=current_patient,
        )
        if res.get("auth_required"):
            return res, "auth_required", res
        if "error" not in res:
            return res, "rescheduled", res
        return res, None, None
    if name == "cancel_appointment":
        res = tool_cancel_appointment(
            db,
            args["appointment_id"],
            args.get("verification_details", ""),
            current_patient=current_patient,
        )
        if "error" not in res:
            return res, "cancelled", res
        return res, None, None
    return {"error": f"Unknown tool {name}"}, None, None


def _run_gemini(
    db: Session,
    session: dict[str, Any],
    user_message: str,
    api_key: str,
    current_patient: Patient | None,
) -> dict[str, Any]:
    client = genai.Client(api_key=api_key)
    history: list[types.Content] = session["history"]
    history.append(types.Content(role="user", parts=[types.Part.from_text(text=user_message)]))

    ui_type = None
    ui_data = None
    today_str = datetime.now(IST).strftime("%Y-%m-%d (%A)")
    auth_context = (
        f"Patient is authenticated (id={current_patient.id}, name={current_patient.full_name}). Do NOT expose raw email/phone unless summarizing confirmation."
        if current_patient
        else "Visitor is NOT authenticated. Do not access private appointments; direct them to Patient Portal login for viewing/rescheduling."
    )

    for _ in range(5):
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=history,
            config=types.GenerateContentConfig(
                system_instruction=f"{SYSTEM_PROMPT}\nToday (IST): {today_str}.\nAuth: {auth_context}",
                tools=[_build_gemini_tools()],
                temperature=0.35,
            ),
        )

        candidate = response.candidates[0] if response.candidates else None
        if candidate and candidate.content:
            history.append(candidate.content)

        if not response.function_calls:
            return {
                "mode": "gemini",
                "reply": response.text or "How can I assist you further?",
                "ui_type": ui_type,
                "ui_data": ui_data,
            }

        tool_response_parts = []
        for fn_call in response.function_calls:
            args = dict(fn_call.args) if fn_call.args else {}
            result, t_type, t_data = _execute_tool(db, fn_call.name, args, current_patient)
            if t_type:
                ui_type, ui_data = t_type, t_data
            tool_response_parts.append(
                types.Part.from_function_response(name=fn_call.name, response={"result": result})
            )
        history.append(types.Content(role="user", parts=tool_response_parts))

    return {
        "mode": "gemini",
        "reply": "I'm sorry, that took too many steps. Could you please rephrase your request?",
        "ui_type": ui_type,
        "ui_data": ui_data,
    }


# ---------------------------------------------------------------------------
# Deterministic NLU & Workflow Assistant (Demo Mode / Gemini fallback)
# ---------------------------------------------------------------------------


def _run_demo_mode(
    db: Session,
    session: dict[str, Any],
    user_message: str,
    current_patient: Patient | None = None,
) -> dict[str, Any]:
    msg = user_message.strip()
    q = msg.lower()
    st = session["demo_state"]
    today_ist = datetime.now(IST).date()

    # 1. Emergency safety check
    if any(w in q for w in ["chest pain", "breathing difficulty", "shortness of breath", "unconscious", "severe bleeding", "emergency"]):
        return {
            "mode": "demo",
            "reply": "If you or someone nearby is experiencing urgent or life-threatening symptoms, please call our 24/7 Emergency Helpline immediately at +91 80 4567 8911 or visit our Emergency Department.",
            "ui_type": None,
            "ui_data": None,
        }

    # 2. Allow resetting/aborting current flow
    if q in ("reset", "start over", "clear") or (
        st["step"] in ("awaiting_confirmation", "awaiting_reschedule_confirmation", "awaiting_cancel_confirmation", "collecting_details")
        and q in ("no", "never mind", "nevermind", "abort", "keep current", "keep appointment")
    ):
        _reset_demo_state(st)
        return {
            "mode": "demo",
            "reply": "No problem — I've cancelled that draft. How else can I help you with your appointments?",
            "ui_type": None,
            "ui_data": None,
        }

    # 3. Explicit confirmation for BOOKING
    if st["step"] == "awaiting_confirmation":
        if any(w in q for w in ["confirm", "yes", "book it", "proceed"]):
            res = tool_create_appointment(
                db,
                st["patient_name"],
                st["phone"],
                st["email"],
                st["doctor_id"],
                st["date"],
                st["time"],
                current_patient=current_patient,
            )
            _reset_demo_state(st)
            if "error" in res:
                return {"mode": "demo", "reply": f"Unable to complete booking: {res['error']}", "ui_type": None, "ui_data": None}
            note = "" if res.get("email_notification_sent") else " (Note: email delivery is currently pending/unconfigured.)"
            return {
                "mode": "demo",
                "reply": f"Your appointment is confirmed! Reference ID: {res['id']}.{note}",
                "ui_type": "confirmation",
                "ui_data": res,
            }
        if "cancel" in q or "change" in q:
            _reset_demo_state(st)
            return {
                "mode": "demo",
                "reply": "Draft cancelled. Let me know which doctor or time slot you prefer.",
                "ui_type": None,
                "ui_data": None,
            }

    # 4. Explicit confirmation for RESCHEDULE
    if st["step"] == "awaiting_reschedule_confirmation":
        if any(w in q for w in ["confirm", "yes", "reschedule", "proceed"]):
            res = tool_reschedule_appointment(
                db,
                st["appointment_id"],
                st["date"],
                st["time"],
                current_patient=current_patient,
            )
            _reset_demo_state(st)
            if res.get("auth_required"):
                return {"mode": "demo", "reply": res["error"], "ui_type": "auth_required", "ui_data": res}
            if "error" in res:
                return {"mode": "demo", "reply": f"Unable to reschedule: {res['error']}", "ui_type": None, "ui_data": None}
            return {
                "mode": "demo",
                "reply": f"Appointment {res['id']} has been rescheduled to {res['appointment_date']} at {res['appointment_time']} (IST).",
                "ui_type": "rescheduled",
                "ui_data": res,
            }

    # 5. Explicit confirmation for CANCEL
    if st["step"] == "awaiting_cancel_confirmation":
        if any(w in q for w in ["confirm", "yes", "cancel it", "proceed"]):
            res = tool_cancel_appointment(
                db,
                st["appointment_id"],
                verification_details=st.get("phone") or st.get("email") or "",
                current_patient=current_patient,
            )
            _reset_demo_state(st)
            if "error" in res:
                return {"mode": "demo", "reply": f"Unable to cancel: {res['error']}", "ui_type": None, "ui_data": None}
            return {
                "mode": "demo",
                "reply": res["message"],
                "ui_type": "cancelled",
                "ui_data": res,
            }

    # 6. Collecting patient details for booking
    if st["step"] == "collecting_details":
        email_match = re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", msg)
        phone_match = re.search(r"(\+?\d[\d\s-]{8,14}\d)", msg)
        if email_match and phone_match:
            email = email_match.group(0)
            phone = phone_match.group(0).strip()
            name_part = msg.replace(email, "").replace(phone, "").replace(",", " ").strip()
            name = re.sub(r"\s+", " ", name_part)
            if len(name) < 2:
                return {
                    "mode": "demo",
                    "reply": "Please also include your full name along with your phone number and email address.",
                    "ui_type": None,
                    "ui_data": None,
                }
            st["patient_name"] = name
            st["phone"] = phone
            st["email"] = email
            st["step"] = "awaiting_confirmation"
            return {
                "mode": "demo",
                "reply": "Please review your booking summary below and click Confirm Booking to finalize:",
                "ui_type": "summary",
                "ui_data": {
                    "patient_name": name,
                    "phone": phone,
                    "email": email,
                    "doctor_id": st["doctor_id"],
                    "doctor_name": st["doctor_name"],
                    "department_name": st["department_name"],
                    "consultation_fee": st["consultation_fee"],
                    "date": st["date"],
                    "time": st["time"],
                },
            }
        return {
            "mode": "demo",
            "reply": "Please share your full name, 10-digit phone number, and email address (e.g. 'Aarav Sharma, 9876543210, aarav@example.com').",
            "ui_type": None,
            "ui_data": None,
        }

    # 7. Reschedule slot selection
    parsed_time = _parse_time_from_text(msg)
    parsed_date = _parse_date_from_text(msg)
    if st["step"] == "selecting_reschedule_slot" and parsed_time and st.get("appointment_id"):
        target_date = parsed_date or st.get("date")
        if not target_date:
            return {
                "mode": "demo",
                "reply": "Which date would you like to move this appointment to? (e.g. tomorrow or YYYY-MM-DD)",
                "ui_type": None,
                "ui_data": None,
            }
        st["date"] = target_date
        st["time"] = parsed_time
        st["step"] = "awaiting_reschedule_confirmation"
        return {
            "mode": "demo",
            "reply": "Please confirm your rescheduled appointment details:",
            "ui_type": "reschedule_summary",
            "ui_data": {
                "appointment_id": st["appointment_id"],
                "doctor_name": st["doctor_name"],
                "department_name": st["department_name"],
                "old_date": st["old_date"],
                "old_time": st["old_time"],
                "new_date": target_date,
                "new_time": parsed_time,
                "consultation_fee": st["consultation_fee"],
            },
        }

    # 8. Appointment ID lookup / cancel / reschedule trigger
    id_match = re.search(r"CC-[A-Z0-9]{4,10}-[A-Z0-9]{4}", msg.upper())
    if id_match:
        appt_id = id_match.group(0)
        if "reschedule" in q:
            if not current_patient:
                return {
                    "mode": "demo",
                    "reply": "Please log in to the Patient Portal to reschedule your appointment securely.",
                    "ui_type": "auth_required",
                    "ui_data": {"auth_required": True, "action": "reschedule"},
                }
            appt_res = tool_get_appointment(db, appt_id, current_patient=current_patient)
            if "error" in appt_res:
                return {"mode": "demo", "reply": appt_res["error"], "ui_type": None, "ui_data": None}
            doc = db.query(Doctor).filter(Doctor.id == appt_res["doctor_id"]).first()
            target_date = parsed_date or (
                _next_available_date_for_doctor(db, doc, today_ist + timedelta(days=1)) if doc else None
            )
            if not doc or not target_date:
                return {"mode": "demo", "reply": "No upcoming available slots were found for this doctor.", "ui_type": None, "ui_data": None}
            avail = tool_get_doctor_availability(db, doc.id, target_date)
            st.update(
                {
                    "step": "selecting_reschedule_slot",
                    "appointment_id": appt_id,
                    "doctor_id": doc.id,
                    "doctor_name": doc.name,
                    "department_name": appt_res["department_name"],
                    "consultation_fee": appt_res["consultation_fee"],
                    "old_date": appt_res["appointment_date"],
                    "old_time": appt_res["appointment_time"],
                    "date": target_date,
                }
            )
            return {
                "mode": "demo",
                "reply": f"Select a new available slot for {appt_id} ({doc.name}) on {target_date} (IST):",
                "ui_type": "reschedule_slots",
                "ui_data": {**avail, "appointment_id": appt_id},
            }

        if "cancel" in q:
            appt_res = tool_get_appointment(db, appt_id, current_patient=current_patient)
            if "error" in appt_res:
                return {"mode": "demo", "reply": appt_res["error"], "ui_type": None, "ui_data": None}
            msg_without_id = msg.upper().replace(appt_id, "")
            email_m = re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", msg)
            phone_m = re.search(r"(\+?\d[\d\s-]{8,14}\d)", msg_without_id)
            ver = email_m.group(0) if email_m else (phone_m.group(0).strip() if phone_m else "")
            if not current_patient and not ver:
                return {
                    "mode": "demo",
                    "reply": f"To cancel {appt_id}, please include your registered phone number or email for verification (or log in to the Patient Portal).",
                    "ui_type": None,
                    "ui_data": None,
                }
            st.update(
                {
                    "step": "awaiting_cancel_confirmation",
                    "appointment_id": appt_id,
                    "phone": ver if phone_m else None,
                    "email": ver if email_m else None,
                }
            )
            return {
                "mode": "demo",
                "reply": f"Please confirm that you want to cancel appointment {appt_id}:",
                "ui_type": "cancel_summary",
                "ui_data": appt_res,
            }

        res = tool_get_appointment(db, appt_id, current_patient=current_patient)
        if "error" in res:
            return {"mode": "demo", "reply": res["error"], "ui_type": None, "ui_data": None}
        return {
            "mode": "demo",
            "reply": f"Here are the details for {appt_id}:",
            "ui_type": "appointment",
            "ui_data": res,
        }

    # 9. View my appointments / Reschedule / Cancel without ID
    if any(p in q for p in ["my appointment", "my booking", "upcoming appointment", "reschedule", "cancel my appointment", "cancel appointment"]):
        if not current_patient:
            if "cancel" in q:
                return {
                    "mode": "demo",
                    "reply": "To cancel an appointment, please share your Appointment ID (e.g. CC-20261230-ABCD) with your registered phone/email, or log in to the Patient Portal to manage your bookings directly.",
                    "ui_type": "auth_required",
                    "ui_data": {"auth_required": True, "action": "cancel"},
                }
            return {
                "mode": "demo",
                "reply": "Please log in to the Patient Portal to view or reschedule your private appointments.",
                "ui_type": "auth_required",
                "ui_data": {"auth_required": True, "action": "appointments"},
            }
        upcoming_only = "reschedule" in q or "cancel" in q
        res = tool_get_patient_appointments(db, current_patient, upcoming_only=upcoming_only)
        items = res.get("appointments", [])
        if not items:
            return {
                "mode": "demo",
                "reply": "You don't have any upcoming appointments to manage right now. Would you like to book one?",
                "ui_type": None,
                "ui_data": None,
            }
        verb = "reschedule" if "reschedule" in q else ("cancel" if "cancel" in q else "manage")
        return {
            "mode": "demo",
            "reply": f"Here are your appointments. Choose one below to {verb}:",
            "ui_type": "my_appointments",
            "ui_data": items,
        }

    # 10. Selecting a slot during booking flow
    if parsed_time and st.get("doctor_id"):
        doc = db.query(Doctor).filter(Doctor.id == st["doctor_id"]).first()
        target_date = parsed_date or st.get("date")
        if not target_date:
            return {
                "mode": "demo",
                "reply": f"Which date would you like to book {st['doctor_name']} at {parsed_time}? (e.g. tomorrow or YYYY-MM-DD)",
                "ui_type": None,
                "ui_data": None,
            }
        if doc:
            slot_err = validate_slot_bookable(db, doc, target_date, parsed_time)
            if slot_err:
                avail = tool_get_doctor_availability(db, doc.id, target_date)
                return {
                    "mode": "demo",
                    "reply": f"{slot_err} Here are the currently available slots for {doc.name} on {target_date}:",
                    "ui_type": "slots" if avail.get("available_slots") else None,
                    "ui_data": avail if avail.get("available_slots") else None,
                }
        st["date"] = target_date
        st["time"] = parsed_time
        # Auto-fill summary if logged in
        if current_patient:
            st["patient_name"] = current_patient.full_name
            st["phone"] = current_patient.phone
            st["email"] = current_patient.email
            st["step"] = "awaiting_confirmation"
            return {
                "mode": "demo",
                "reply": "Please review your booking summary below and click Confirm Booking to finalize:",
                "ui_type": "summary",
                "ui_data": {
                    "patient_name": current_patient.full_name,
                    "phone": current_patient.phone,
                    "email": current_patient.email,
                    "doctor_id": st["doctor_id"],
                    "doctor_name": st["doctor_name"],
                    "department_name": st["department_name"],
                    "consultation_fee": st["consultation_fee"],
                    "date": st["date"],
                    "time": st["time"],
                },
            }
        st["step"] = "collecting_details"
        return {
            "mode": "demo",
            "reply": f"Great! {st['doctor_name']} is available on {target_date} at {parsed_time} (IST). Please enter your full name, 10-digit phone number, and email address (e.g. 'Aarav Sharma, 9876543210, aarav@example.com').",
            "ui_type": None,
            "ui_data": None,
        }

    # 11. Doctor selection by name / partial name / ID (including unavailable doctors!)
    all_docs_orm = db.query(Doctor).options(joinedload(Doctor.department)).order_by(Doctor.name).all()
    matched_doc = _match_doctor_by_name(all_docs_orm, msg)
    if matched_doc:
        if not matched_doc.is_available:
            dept_name = matched_doc.department.name if matched_doc.department else None
            alternatives = tool_recommend_doctors(db, department=dept_name, preference_date=parsed_date, limit=3)
            return {
                "mode": "demo",
                "reply": f"{matched_doc.name} is currently unavailable for appointments. Here are other available specialists in {dept_name or 'the hospital'}:",
                "ui_type": "doctors" if alternatives else None,
                "ui_data": alternatives if alternatives else None,
            }

        target_date = parsed_date
        if not target_date:
            # Never assume date silently: suggest next available date clearly
            next_d = _next_available_date_for_doctor(db, matched_doc)
            if not next_d:
                return {
                    "mode": "demo",
                    "reply": f"{matched_doc.name} has no available slots in the next 14 days.",
                    "ui_type": None,
                    "ui_data": None,
                }
            target_date = next_d

        avail = tool_get_doctor_availability(db, matched_doc.id, target_date)
        if "error" in avail:
            return {"mode": "demo", "reply": avail["error"], "ui_type": None, "ui_data": None}

        period = _parse_time_period(msg)
        slots = _filter_slots_by_period(avail.get("available_slots", []), period)
        if not slots:
            reason = avail.get("reason") or f"No available {period + ' ' if period else ''}slots for {matched_doc.name} on {target_date}."
            next_d = _next_available_date_for_doctor(db, matched_doc, datetime.strptime(target_date, "%Y-%m-%d").date() + timedelta(days=1))
            hint = f" Next available date: {next_d}." if next_d else ""
            return {
                "mode": "demo",
                "reply": f"{reason}{hint}",
                "ui_type": None,
                "ui_data": None,
            }

        st.update(
            {
                "doctor_id": matched_doc.id,
                "doctor_name": matched_doc.name,
                "department_id": matched_doc.department_id,
                "department_name": matched_doc.department.name if matched_doc.department else "",
                "consultation_fee": matched_doc.consultation_fee,
                "date": target_date,
                "step": "selecting_slot",
            }
        )
        return {
            "mode": "demo",
            "reply": f"Here are real-time available slots for {matched_doc.name} ({st['department_name']}, ₹{matched_doc.consultation_fee}) on {target_date} (IST). Please select a time:",
            "ui_type": "slots",
            "ui_data": {**avail, "available_slots": slots},
        }

    # 12. Department / language / budget / date doctor recommendations
    dept_name = _extract_department(msg)
    lang = _extract_language(msg)
    max_fee = _extract_max_fee(msg)
    if dept_name or lang or max_fee or (parsed_date and any(w in q for w in ["doctor", "available", "slot", "book"])):
        recs = tool_recommend_doctors(
            db,
            department=dept_name,
            preference_date=parsed_date,
            language=lang,
            max_fee=max_fee,
            limit=6,
        )
        if not recs:
            return {
                "mode": "demo",
                "reply": f"I couldn't find available doctors matching those exact filters{f' on {parsed_date}' if parsed_date else ''}. Try a different date, language, or department.",
                "ui_type": None,
                "ui_data": None,
            }
        label_parts = []
        if dept_name:
            label_parts.append(dept_name.title())
        if lang:
            label_parts.append(f"speaking {lang}")
        if max_fee:
            label_parts.append(f"under ₹{max_fee}")
        if parsed_date:
            label_parts.append(f"available on {parsed_date}")
        desc = " ".join(label_parts) or "matching your request"
        return {
            "mode": "demo",
            "reply": f"Based on your preferences ({desc}), here are our real-time recommended specialists. Click View Slots to check times:",
            "ui_type": "doctors",
            "ui_data": recs,
        }

    # 13. List departments
    if "department" in q:
        depts = tool_get_departments(db)
        lines = "\n".join(f"• {d['name']} — {d['tagline']}" for d in depts)
        return {
            "mode": "demo",
            "reply": f"CityCare Hospital has {len(depts)} specialized departments:\n{lines}\n\nWhich department or doctor would you like to check?",
            "ui_type": None,
            "ui_data": None,
        }

    # 14. Incomplete booking intent -> ask clarifying follow-up question
    if any(w in q for w in ["book", "appointment", "schedule", "availability", "check slot"]):
        return {
            "mode": "demo",
            "reply": "I'd be happy to help schedule your appointment! Which department or doctor do you prefer, and what date works best for you (for example: 'Cardiologist tomorrow' or 'Dr. Arjun Mehta on Friday')?",
            "ui_type": None,
            "ui_data": None,
        }

    # 15. General find doctor / consultation fee query
    if any(w in q for w in ["fee", "fees", "cost", "charge", "price", "find", "doctor", "specialist", "recommend"]):
        recs = tool_recommend_doctors(db, limit=6)
        if any(w in q for w in ["fee", "fees", "cost", "charge", "price"]):
            lines = "\n".join(
                f"• {d['name']} ({d['department_name']}, {d['experience_years']} yrs) — ₹{d['consultation_fee']}"
                for d in recs
            )
            return {
                "mode": "demo",
                "reply": f"Here are consultation fees for our available doctors:\n{lines}\n\nSelect any doctor below to view their profile or check real-time slots:",
                "ui_type": "doctors",
                "ui_data": recs,
            }
        return {
            "mode": "demo",
            "reply": "Here are some of our available specialists across departments. You can filter by department, language, fee, or preferred date:",
            "ui_type": "doctors",
            "ui_data": recs,
        }

    return {
        "mode": "demo",
        "reply": "Hello! I'm Maya, your CityCare Hospital AI Appointment Assistant. I can help you find doctors, check real-time availability, and book, reschedule, or cancel appointments. What would you like to do?",
        "ui_type": None,
        "ui_data": None,
    }


def process_chat_message(
    db: Session,
    session_id: str,
    message: str,
    current_patient: Patient | None = None,
) -> dict[str, Any]:
    """Main entry point called by POST /api/chat. Uses live Gemini when GEMINI_API_KEY
    and `google-genai` are available; falls back safely to deterministic Demo Mode."""
    # Only treat patient as authenticated for private actions if email is verified
    verified_patient = current_patient if (current_patient and current_patient.email_verified) else None
    session = _get_session(session_id, verified_patient)
    gemini_key = (getattr(settings, "GEMINI_API_KEY", "") or os.getenv("GEMINI_API_KEY", "")).strip()
    if gemini_key and genai is not None and types is not None:
        try:
            return _run_gemini(db, session, message, gemini_key, verified_patient)
        except Exception as exc:
            logger.warning("Gemini API call failed, falling back to Demo Mode: %s", exc)
            res = _run_demo_mode(db, session, message, current_patient=verified_patient)
            res["reply"] = f"[AI Assistant temporarily using backup mode]\n{res['reply']}"
            return res
    return _run_demo_mode(db, session, message, current_patient=verified_patient)
