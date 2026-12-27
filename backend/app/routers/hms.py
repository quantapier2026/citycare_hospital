# Hospital Management System (HMS) admin router:
# Provides RBAC-protected endpoints for Overview stats, Global Search, Patients,
# Departments, Staff & Roles, Financials, Chatbot FAQs, Broadcasts, Reports, and Settings.
import csv
from datetime import datetime, timedelta, timezone
import io
import json
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    get_current_admin_user,
    hash_password,
    require_roles,
)
from app.models.admin import AdminUser
from app.models.appointment import Appointment
from app.models.audit_log import AdminAuditLog
from app.models.blocked_slot import DoctorBlockedSlot
from app.models.department import Department
from app.models.doctor import Doctor
from app.models.hms import (
    ChatbotInteraction,
    HospitalFAQ,
    HospitalSettings,
    PaymentRecord,
)
from app.models.patient import Patient, PatientNotification
from app.services.email_service import send_appointment_email
from app.services.resend_service import is_resend_configured

router = APIRouter(prefix="/api/admin", tags=["HMS Admin"])
IST = ZoneInfo("Asia/Kolkata")

VALID_ROLES = {"super_admin", "hospital_admin", "receptionist", "doctor"}


def _audit(
    db: Session,
    admin: AdminUser,
    action: str,
    target_type: str,
    target_id: str,
    details: str = "",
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


def get_or_create_hospital_settings(db: Session) -> HospitalSettings:
    cfg = db.query(HospitalSettings).filter(HospitalSettings.id == 1).first()
    if not cfg:
        cfg = HospitalSettings(id=1)
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


# ---------------- CURRENT ADMIN PROFILE ----------------


@router.get("/me")
def get_admin_me(admin: AdminUser = Depends(get_current_admin_user)):
    return {
        "id": admin.id,
        "username": admin.username,
        "full_name": admin.full_name,
        "email": admin.email,
        "role": admin.role,
        "doctor_id": admin.doctor_id,
        "is_active": admin.is_active,
        "created_at": admin.created_at,
    }


# ---------------- GLOBAL SEARCH ----------------


@router.get("/search")
def global_search(
    q: str = Query(..., min_length=1, max_length=100),
    admin: AdminUser = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    term = q.strip()
    like = f"%{term}%"

    results: dict[str, list[dict]] = {
        "patients": [],
        "doctors": [],
        "departments": [],
        "appointments": [],
    }

    if admin.role in ("super_admin", "hospital_admin", "receptionist"):
        patients = (
            db.query(Patient)
            .filter(
                (Patient.id.ilike(like))
                | (Patient.full_name.ilike(like))
                | (Patient.email.ilike(like))
                | (Patient.phone.ilike(like))
            )
            .limit(6)
            .all()
        )
        results["patients"] = [
            {
                "id": p.id,
                "full_name": p.full_name,
                "email": p.email,
                "email_verified": p.email_verified,
                "is_active": p.is_active,
            }
            for p in patients
        ]

    doctors = (
        db.query(Doctor)
        .filter(
            (Doctor.id.ilike(like))
            | (Doctor.name.ilike(like))
            | (Doctor.specialty.ilike(like))
        )
        .limit(6)
        .all()
    )
    results["doctors"] = [
        {"id": d.id, "name": d.name, "specialty": d.specialty, "is_available": d.is_available}
        for d in doctors
    ]

    departments = (
        db.query(Department)
        .filter((Department.name.ilike(like)) | (Department.id.ilike(like)))
        .limit(5)
        .all()
    )
    results["departments"] = [
        {"id": d.id, "name": d.name, "head_doctor": d.head_doctor, "is_active": d.is_active}
        for d in departments
    ]

    appt_q = db.query(Appointment).filter(
        (Appointment.id.ilike(like))
        | (Appointment.patient_name.ilike(like))
        | (Appointment.email.ilike(like))
        | (Appointment.phone.ilike(like))
    )
    if admin.role == "doctor" and admin.doctor_id:
        appt_q = appt_q.filter(Appointment.doctor_id == admin.doctor_id)
    appts = appt_q.order_by(Appointment.created_at.desc()).limit(6).all()
    doc_map = {d.id: d.name for d in db.query(Doctor).all()}
    results["appointments"] = [
        {
            "id": a.id,
            "patient_name": a.patient_name,
            "doctor_name": doc_map.get(a.doctor_id, ""),
            "appointment_date": a.appointment_date,
            "appointment_time": a.appointment_time,
            "status": a.status,
        }
        for a in appts
    ]
    return results


# ---------------- PATIENT MANAGEMENT ----------------


@router.get("/patients")
def list_patients(
    search: str = Query(default="", max_length=120),
    status_filter: str = Query(default="all", alias="status"),
    verified_filter: str = Query(default="all", alias="verified"),
    date_from: str = Query(default=""),
    date_to: str = Query(default=""),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=100),
    _: AdminUser = Depends(require_roles("super_admin", "hospital_admin", "receptionist")),
    db: Session = Depends(get_db),
):
    q = db.query(Patient)
    if search.strip():
        like = f"%{search.strip()}%"
        q = q.filter(
            (Patient.id.ilike(like))
            | (Patient.full_name.ilike(like))
            | (Patient.email.ilike(like))
            | (Patient.phone.ilike(like))
        )
    if status_filter == "active":
        q = q.filter(Patient.is_active == True)  # noqa: E712
    elif status_filter == "inactive":
        q = q.filter(Patient.is_active == False)  # noqa: E712

    if verified_filter == "verified":
        q = q.filter(Patient.email_verified == True)  # noqa: E712
    elif verified_filter == "unverified":
        q = q.filter(Patient.email_verified == False)  # noqa: E712

    if date_from:
        try:
            dt_from = datetime.strptime(date_from, "%Y-%m-%d").replace(tzinfo=timezone.utc)
            q = q.filter(Patient.created_at >= dt_from)
        except ValueError:
            pass
    if date_to:
        try:
            dt_to = datetime.strptime(date_to, "%Y-%m-%d").replace(tzinfo=timezone.utc) + timedelta(days=1)
            q = q.filter(Patient.created_at < dt_to)
        except ValueError:
            pass

    total = q.count()
    rows = q.order_by(Patient.created_at.desc()).offset((page - 1) * limit).limit(limit).all()

    # Aggregate appointment counts per patient
    appt_counts: dict[str, int] = {}
    if rows:
        p_ids = [r.id for r in rows]
        for (pid,) in db.query(Appointment.patient_id).filter(Appointment.patient_id.in_(p_ids)).all():
            if pid:
                appt_counts[pid] = appt_counts.get(pid, 0) + 1

    return {
        "total": total,
        "page": page,
        "limit": limit,
        "items": [
            {
                "id": p.id,
                "full_name": p.full_name,
                "email": p.email,
                "phone": p.phone,
                "date_of_birth": p.date_of_birth,
                "gender": p.gender,
                "email_verified": p.email_verified,
                "mobile_verified": False,
                "is_active": p.is_active,
                "appointment_count": appt_counts.get(p.id, 0),
                "created_at": p.created_at,
            }
            for p in rows
        ],
    }


@router.get("/patients/{patient_id}")
def get_patient_detail(
    patient_id: str,
    _: AdminUser = Depends(require_roles("super_admin", "hospital_admin", "receptionist")),
    db: Session = Depends(get_db),
):
    p = db.query(Patient).filter(Patient.id == patient_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Patient not found")

    appts = (
        db.query(Appointment)
        .filter(Appointment.patient_id == p.id)
        .order_by(Appointment.appointment_date.desc(), Appointment.created_at.desc())
        .all()
    )
    docs = {d.id: d.name for d in db.query(Doctor).all()}
    depts = {d.id: d.name for d in db.query(Department).all()}
    today_str = datetime.now(IST).date().isoformat()

    history = [
        {
            "id": a.id,
            "doctor_name": docs.get(a.doctor_id, ""),
            "department_name": depts.get(a.department_id, ""),
            "appointment_date": a.appointment_date,
            "appointment_time": a.appointment_time,
            "status": a.status,
            "booking_source": a.booking_source,
            "is_upcoming": a.status in ("confirmed", "pending") and a.appointment_date >= today_str,
        }
        for a in appts
    ]

    return {
        "id": p.id,
        "full_name": p.full_name,
        "email": p.email,
        "phone": p.phone,
        "date_of_birth": p.date_of_birth,
        "gender": p.gender,
        "email_verified": p.email_verified,
        "mobile_verified": False,
        "is_active": p.is_active,
        "created_at": p.created_at,
        "appointments": history,
    }


class PatientStatusIn(BaseModel):
    is_active: bool


@router.patch("/patients/{patient_id}/status")
def set_patient_status(
    patient_id: str,
    payload: PatientStatusIn,
    admin: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    p = db.query(Patient).filter(Patient.id == patient_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Patient not found")
    p.is_active = payload.is_active
    db.commit()
    _audit(
        db,
        admin,
        "ACTIVATE_PATIENT" if payload.is_active else "DEACTIVATE_PATIENT",
        "patient",
        p.id,
        f"is_active={payload.is_active}",
    )
    return {"id": p.id, "is_active": p.is_active}


# ---------------- APPOINTMENT RESCHEDULE ----------------


class AdminRescheduleIn(BaseModel):
    appointment_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    appointment_time: str = Field(min_length=4, max_length=20)


@router.post("/appointments/{appointment_id}/reschedule")
def admin_reschedule_appointment(
    appointment_id: str,
    payload: AdminRescheduleIn,
    admin: AdminUser = Depends(require_roles("super_admin", "hospital_admin", "receptionist")),
    db: Session = Depends(get_db),
):
    appt = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appt:
        raise HTTPException(status_code=404, detail="Appointment not found")
    if appt.status == "cancelled":
        raise HTTPException(status_code=400, detail="Cannot reschedule a cancelled appointment")

    doctor = db.query(Doctor).filter(Doctor.id == appt.doctor_id).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")

    valid_slots = json.loads(doctor.available_slots_json)
    if payload.appointment_time not in valid_slots:
        raise HTTPException(status_code=400, detail="Selected time slot is not in doctor's schedule")

    blocks = (
        db.query(DoctorBlockedSlot)
        .filter(
            DoctorBlockedSlot.doctor_id == doctor.id,
            DoctorBlockedSlot.blocked_date == payload.appointment_date,
        )
        .all()
    )
    if any(b.blocked_time is None or b.blocked_time == payload.appointment_time for b in blocks):
        raise HTTPException(status_code=409, detail="Selected slot is blocked")

    conflict = (
        db.query(Appointment)
        .filter(
            Appointment.doctor_id == doctor.id,
            Appointment.appointment_date == payload.appointment_date,
            Appointment.appointment_time == payload.appointment_time,
            Appointment.status != "cancelled",
            Appointment.id != appt.id,
        )
        .first()
    )
    if conflict:
        raise HTTPException(status_code=409, detail="Slot already booked by another patient")

    old_slot = f"{appt.appointment_date} {appt.appointment_time}"
    appt.appointment_date = payload.appointment_date
    appt.appointment_time = payload.appointment_time
    appt.status = "confirmed"
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Slot conflict; please choose another time")

    send_appointment_email(db, appt, "confirmation")
    if appt.patient_id:
        db.add(
            PatientNotification(
                patient_id=appt.patient_id,
                appointment_id=appt.id,
                notification_type="reschedule",
                title=f"Appointment Rescheduled ({appt.id})",
                message=f"Your appointment was rescheduled to {appt.appointment_date} at {appt.appointment_time} (IST).",
                is_read=False,
            )
        )
        db.commit()

    _audit(
        db,
        admin,
        "RESCHEDULE_APPOINTMENT",
        "appointment",
        appt.id,
        f"{old_slot} -> {appt.appointment_date} {appt.appointment_time}",
    )
    return {"id": appt.id, "appointment_date": appt.appointment_date, "appointment_time": appt.appointment_time, "status": appt.status}


# ---------------- DEPARTMENT EDIT / DELETE ----------------


class DepartmentUpdateIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    tagline: str = Field(min_length=2, max_length=200)
    description: str = Field(min_length=5)
    image: str = Field(min_length=5, max_length=500)
    head_doctor: str = Field(min_length=2, max_length=120)
    treatments: list[str] = []
    is_active: bool = True


@router.put("/departments/{dept_id}")
def update_department(
    dept_id: str,
    payload: DepartmentUpdateIn,
    admin: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    dept = db.query(Department).filter(Department.id == dept_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
    dept.name = payload.name
    dept.tagline = payload.tagline
    dept.description = payload.description
    dept.image = payload.image
    dept.head_doctor = payload.head_doctor
    dept.treatments_json = json.dumps(payload.treatments)
    dept.is_active = payload.is_active
    db.commit()
    _audit(db, admin, "UPDATE_DEPARTMENT", "department", dept.id, dept.name)
    return {"id": dept.id, "name": dept.name, "is_active": dept.is_active}


@router.delete("/departments/{dept_id}")
def delete_or_deactivate_department(
    dept_id: str,
    admin: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    dept = db.query(Department).filter(Department.id == dept_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
    has_docs = db.query(Doctor).filter(Doctor.department_id == dept_id).first() is not None
    has_appts = db.query(Appointment).filter(Appointment.department_id == dept_id).first() is not None
    if has_docs or has_appts:
        dept.is_active = False
        db.commit()
        _audit(db, admin, "DEACTIVATE_DEPARTMENT", "department", dept.id, "Has linked doctors/appointments")
        return {"id": dept.id, "action": "deactivated", "is_active": False}
    db.delete(dept)
    db.commit()
    _audit(db, admin, "DELETE_DEPARTMENT", "department", dept_id, dept.name)
    return {"id": dept_id, "action": "deleted"}


# ---------------- STAFF & ADMIN MANAGEMENT (SUPER_ADMIN ONLY) ----------------


class StaffCreateIn(BaseModel):
    username: str = Field(min_length=3, max_length=80)
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(default="", max_length=150)
    role: str = Field(pattern=r"^(super_admin|hospital_admin|receptionist|doctor)$")
    doctor_id: str | None = None
    password: str = Field(min_length=8, max_length=128)


class StaffUpdateIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(default="", max_length=150)
    role: str = Field(pattern=r"^(super_admin|hospital_admin|receptionist|doctor)$")
    doctor_id: str | None = None
    is_active: bool = True


class StaffResetPasswordIn(BaseModel):
    new_password: str = Field(min_length=8, max_length=128)


@router.get("/staff")
def list_staff(
    _: AdminUser = Depends(require_roles("super_admin")),
    db: Session = Depends(get_db),
):
    rows = db.query(AdminUser).order_by(AdminUser.created_at.desc()).all()
    return [
        {
            "id": s.id,
            "username": s.username,
            "full_name": s.full_name,
            "email": s.email,
            "role": s.role,
            "doctor_id": s.doctor_id,
            "is_active": s.is_active,
            "created_at": s.created_at,
        }
        for s in rows
    ]


@router.post("/staff", status_code=201)
def create_staff(
    payload: StaffCreateIn,
    admin: AdminUser = Depends(require_roles("super_admin")),
    db: Session = Depends(get_db),
):
    if db.query(AdminUser).filter(AdminUser.username == payload.username.strip()).first():
        raise HTTPException(status_code=409, detail="Username already exists")
    staff = AdminUser(
        username=payload.username.strip(),
        full_name=payload.full_name.strip(),
        email=payload.email.strip().lower(),
        role=payload.role,
        doctor_id=payload.doctor_id or None,
        hashed_password=hash_password(payload.password),
        is_active=True,
    )
    db.add(staff)
    db.commit()
    db.refresh(staff)
    _audit(db, admin, "CREATE_STAFF", "staff", str(staff.id), f"{staff.username} role={staff.role}")
    return {"id": staff.id, "username": staff.username, "role": staff.role}


@router.put("/staff/{staff_id}")
def update_staff(
    staff_id: int,
    payload: StaffUpdateIn,
    admin: AdminUser = Depends(require_roles("super_admin")),
    db: Session = Depends(get_db),
):
    staff = db.query(AdminUser).filter(AdminUser.id == staff_id).first()
    if not staff:
        raise HTTPException(status_code=404, detail="Staff account not found")
    if staff.id == admin.id and not payload.is_active:
        raise HTTPException(status_code=400, detail="You cannot deactivate your own account")
    staff.full_name = payload.full_name.strip()
    staff.email = payload.email.strip().lower()
    staff.role = payload.role
    staff.doctor_id = payload.doctor_id or None
    staff.is_active = payload.is_active
    db.commit()
    _audit(
        db,
        admin,
        "UPDATE_STAFF",
        "staff",
        str(staff.id),
        f"role={staff.role} active={staff.is_active}",
    )
    return {"id": staff.id, "username": staff.username, "role": staff.role, "is_active": staff.is_active}


@router.post("/staff/{staff_id}/reset-password")
def reset_staff_password(
    staff_id: int,
    payload: StaffResetPasswordIn,
    admin: AdminUser = Depends(require_roles("super_admin")),
    db: Session = Depends(get_db),
):
    staff = db.query(AdminUser).filter(AdminUser.id == staff_id).first()
    if not staff:
        raise HTTPException(status_code=404, detail="Staff account not found")
    staff.hashed_password = hash_password(payload.new_password)
    db.commit()
    _audit(db, admin, "RESET_STAFF_PASSWORD", "staff", str(staff.id), staff.username)
    return {"reset": True}


# ---------------- FINANCIAL MANAGEMENT ----------------


@router.get("/financials/summary")
def get_financial_summary(
    _: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    records = db.query(PaymentRecord).all()
    if not records:
        return {
            "payments_configured": False,
            "has_records": False,
            "total_collected": 0,
            "total_pending": 0,
            "total_refunded": 0,
            "by_method": [],
            "by_month": [],
            "message": "Online payment gateway is not configured and no payment records exist yet.",
        }

    collected = sum(r.amount for r in records if r.status == "paid")
    pending = sum(r.amount for r in records if r.status == "pending")
    refunded = sum(r.amount for r in records if r.status == "refunded")
    by_method: dict[str, int] = {}
    by_month: dict[str, int] = {}
    for r in records:
        if r.status == "paid":
            by_method[r.method] = by_method.get(r.method, 0) + r.amount
            m = r.created_at.strftime("%Y-%m")
            by_month[m] = by_month.get(m, 0) + r.amount

    return {
        "payments_configured": True,
        "has_records": True,
        "total_collected": collected,
        "total_pending": pending,
        "total_refunded": refunded,
        "by_method": [{"method": k, "amount": v} for k, v in by_method.items()],
        "by_month": [{"month": k, "amount": v} for k, v in sorted(by_month.items())],
    }


@router.get("/financials/payments")
def list_payments(
    _: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    rows = db.query(PaymentRecord).order_by(PaymentRecord.created_at.desc()).limit(200).all()
    return [
        {
            "id": r.id,
            "appointment_id": r.appointment_id,
            "amount": r.amount,
            "currency": r.currency,
            "method": r.method,
            "status": r.status,
            "reference_id": r.reference_id,
            "created_at": r.created_at,
        }
        for r in rows
    ]


# ---------------- AI RECEPTIONIST (CHATBOT) MANAGEMENT ----------------


class ChatbotConfigIn(BaseModel):
    chatbot_enabled: bool
    chatbot_welcome_message: str = Field(min_length=5, max_length=1000)
    chatbot_behavior_note: str = Field(min_length=5, max_length=1000)


class FAQUpsertIn(BaseModel):
    question: str = Field(min_length=3, max_length=300)
    answer: str = Field(min_length=3, max_length=2000)
    category: str = Field(default="General", max_length=80)
    is_active: bool = True


@router.get("/chatbot/stats")
def get_chatbot_stats(
    _: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    cfg = get_or_create_hospital_settings(db)
    interactions = db.query(ChatbotInteraction).all()
    unique_sessions = len({i.session_id for i in interactions})
    unresolved = [
        {"id": i.id, "query": i.user_query, "created_at": i.created_at}
        for i in sorted(interactions, key=lambda x: x.created_at, reverse=True)
        if not i.resolved
    ][:20]
    bot_bookings = (
        db.query(Appointment)
        .filter(Appointment.booking_source.in_(["chatbot", "ai", "ai_receptionist"]))
        .count()
    )
    faqs_count = db.query(HospitalFAQ).filter(HospitalFAQ.is_active == True).count()  # noqa: E712

    return {
        "chatbot_enabled": cfg.chatbot_enabled,
        "total_messages": len(interactions),
        "total_conversations": unique_sessions,
        "chatbot_bookings": bot_bookings,
        "unresolved_count": len([i for i in interactions if not i.resolved]),
        "unresolved_queries": unresolved,
        "active_faqs": faqs_count,
    }


@router.get("/chatbot/config")
def get_chatbot_config(
    _: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    cfg = get_or_create_hospital_settings(db)
    return {
        "chatbot_enabled": cfg.chatbot_enabled,
        "chatbot_welcome_message": cfg.chatbot_welcome_message,
        "chatbot_behavior_note": cfg.chatbot_behavior_note,
    }


@router.put("/chatbot/config")
def update_chatbot_config(
    payload: ChatbotConfigIn,
    admin: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    cfg = get_or_create_hospital_settings(db)
    cfg.chatbot_enabled = payload.chatbot_enabled
    cfg.chatbot_welcome_message = payload.chatbot_welcome_message.strip()
    cfg.chatbot_behavior_note = payload.chatbot_behavior_note.strip()
    db.commit()
    _audit(db, admin, "UPDATE_CHATBOT_CONFIG", "chatbot", "1", f"enabled={cfg.chatbot_enabled}")
    return payload.model_dump()


@router.get("/chatbot/faqs")
def list_faqs(
    _: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    rows = db.query(HospitalFAQ).order_by(HospitalFAQ.id.desc()).all()
    return [
        {
            "id": f.id,
            "question": f.question,
            "answer": f.answer,
            "category": f.category,
            "is_active": f.is_active,
            "updated_at": f.updated_at,
        }
        for f in rows
    ]


@router.post("/chatbot/faqs", status_code=201)
def create_faq(
    payload: FAQUpsertIn,
    admin: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    faq = HospitalFAQ(
        question=payload.question.strip(),
        answer=payload.answer.strip(),
        category=payload.category.strip(),
        is_active=payload.is_active,
    )
    db.add(faq)
    db.commit()
    db.refresh(faq)
    _audit(db, admin, "CREATE_FAQ", "faq", str(faq.id), faq.question[:80])
    return {"id": faq.id, "question": faq.question}


@router.put("/chatbot/faqs/{faq_id}")
def update_faq(
    faq_id: int,
    payload: FAQUpsertIn,
    admin: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    faq = db.query(HospitalFAQ).filter(HospitalFAQ.id == faq_id).first()
    if not faq:
        raise HTTPException(status_code=404, detail="FAQ not found")
    faq.question = payload.question.strip()
    faq.answer = payload.answer.strip()
    faq.category = payload.category.strip()
    faq.is_active = payload.is_active
    db.commit()
    _audit(db, admin, "UPDATE_FAQ", "faq", str(faq.id), faq.question[:80])
    return {"id": faq.id, "question": faq.question}


@router.delete("/chatbot/faqs/{faq_id}")
def delete_faq(
    faq_id: int,
    admin: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    faq = db.query(HospitalFAQ).filter(HospitalFAQ.id == faq_id).first()
    if not faq:
        raise HTTPException(status_code=404, detail="FAQ not found")
    db.delete(faq)
    db.commit()
    _audit(db, admin, "DELETE_FAQ", "faq", str(faq_id), "")
    return {"deleted": True}


# ---------------- BROADCAST ANNOUNCEMENTS ----------------


class BroadcastIn(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    message: str = Field(min_length=5, max_length=1000)


@router.post("/notifications/broadcast")
def broadcast_announcement(
    payload: BroadcastIn,
    admin: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    active_patients = db.query(Patient).filter(Patient.is_active == True).all()  # noqa: E712
    for p in active_patients:
        db.add(
            PatientNotification(
                patient_id=p.id,
                notification_type="announcement",
                title=payload.title.strip(),
                message=payload.message.strip(),
                is_read=False,
            )
        )
    db.commit()
    _audit(
        db,
        admin,
        "BROADCAST_ANNOUNCEMENT",
        "notification",
        "all_patients",
        f"recipients={len(active_patients)} title={payload.title[:60]}",
    )
    return {"sent_in_portal": len(active_patients)}


# ---------------- REPORTS & CSV EXPORTS ----------------


@router.get("/reports/{report_type}")
def get_report(
    report_type: str,
    date_from: str = Query(default=""),
    date_to: str = Query(default=""),
    export: bool = Query(default=False),
    admin: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    docs = {d.id: d for d in db.query(Doctor).all()}
    depts = {d.id: d for d in db.query(Department).all()}

    appt_q = db.query(Appointment)
    if date_from:
        appt_q = appt_q.filter(Appointment.appointment_date >= date_from)
    if date_to:
        appt_q = appt_q.filter(Appointment.appointment_date <= date_to)
    appts = appt_q.all()

    rows: list[dict] = []
    headers: list[str] = []

    if report_type in ("appointments", "cancellations"):
        filtered = [a for a in appts if a.status == "cancelled"] if report_type == "cancellations" else appts
        headers = ["ID", "Patient", "Doctor", "Department", "Date", "Time", "Status", "Source"]
        rows = [
            {
                "ID": a.id,
                "Patient": a.patient_name,
                "Doctor": docs[a.doctor_id].name if a.doctor_id in docs else "",
                "Department": depts[a.department_id].name if a.department_id in depts else "",
                "Date": a.appointment_date,
                "Time": a.appointment_time,
                "Status": a.status,
                "Source": a.booking_source,
            }
            for a in filtered
        ]
    elif report_type == "doctors":
        counts: dict[str, dict] = {}
        for a in appts:
            entry = counts.setdefault(a.doctor_id, {"total": 0, "completed": 0, "cancelled": 0})
            entry["total"] += 1
            if a.status == "completed":
                entry["completed"] += 1
            elif a.status == "cancelled":
                entry["cancelled"] += 1
        headers = ["Doctor", "Department", "Total", "Completed", "Cancelled", "Fee"]
        rows = [
            {
                "Doctor": d.name,
                "Department": depts[d.department_id].name if d.department_id in depts else "",
                "Total": counts.get(d.id, {}).get("total", 0),
                "Completed": counts.get(d.id, {}).get("completed", 0),
                "Cancelled": counts.get(d.id, {}).get("cancelled", 0),
                "Fee": d.consultation_fee,
            }
            for d in docs.values()
        ]
    elif report_type == "departments":
        counts = {}
        for a in appts:
            entry = counts.setdefault(a.department_id, {"total": 0, "completed": 0, "cancelled": 0})
            entry["total"] += 1
            if a.status == "completed":
                entry["completed"] += 1
            elif a.status == "cancelled":
                entry["cancelled"] += 1
        headers = ["Department", "Doctors", "Total Appointments", "Completed", "Cancelled"]
        rows = [
            {
                "Department": d.name,
                "Doctors": sum(1 for doc in docs.values() if doc.department_id == d.id),
                "Total Appointments": counts.get(d.id, {}).get("total", 0),
                "Completed": counts.get(d.id, {}).get("completed", 0),
                "Cancelled": counts.get(d.id, {}).get("cancelled", 0),
            }
            for d in depts.values()
        ]
    elif report_type == "patients":
        pq = db.query(Patient).order_by(Patient.created_at.desc()).all()
        headers = ["Patient ID", "Full Name", "Email", "Verified", "Active", "Registered"]
        rows = [
            {
                "Patient ID": p.id,
                "Full Name": p.full_name,
                "Email": p.email,
                "Verified": "Yes" if p.email_verified else "No",
                "Active": "Yes" if p.is_active else "No",
                "Registered": p.created_at.strftime("%Y-%m-%d"),
            }
            for p in pq
        ]
    else:
        raise HTTPException(status_code=400, detail="Unsupported report type")

    if export:
        buf = io.StringIO()
        writer = csv.DictWriter(buf, fieldnames=headers)
        writer.writeheader()
        writer.writerows(rows)
        _audit(db, admin, "EXPORT_REPORT", "report", report_type, f"rows={len(rows)}")
        buf.seek(0)
        return StreamingResponse(
            iter([buf.getvalue()]),
            media_type="text/csv",
            headers={"Content-Disposition": f"attachment; filename=citycare_{report_type}_report.csv"},
        )

    return {"report_type": report_type, "headers": headers, "rows": rows, "total": len(rows)}


# ---------------- HOSPITAL SETTINGS ----------------


class HospitalSettingsIn(BaseModel):
    hospital_name: str = Field(min_length=2, max_length=150)
    logo_url: str = Field(default="", max_length=500)
    address: str = Field(min_length=4, max_length=300)
    phone: str = Field(min_length=5, max_length=40)
    emergency_phone: str = Field(min_length=5, max_length=40)
    email: str = Field(min_length=5, max_length=150)
    operating_hours: str = Field(min_length=4, max_length=160)
    cancellation_hours_notice: int = Field(ge=0, le=72)
    max_bookings_per_day: int = Field(ge=1, le=50)


@router.get("/settings")
def get_hospital_settings(
    _: AdminUser = Depends(require_roles("super_admin", "hospital_admin")),
    db: Session = Depends(get_db),
):
    cfg = get_or_create_hospital_settings(db)
    return {
        "hospital_name": cfg.hospital_name,
        "logo_url": cfg.logo_url,
        "address": cfg.address,
        "phone": cfg.phone,
        "emergency_phone": cfg.emergency_phone,
        "email": cfg.email,
        "operating_hours": cfg.operating_hours,
        "cancellation_hours_notice": cfg.cancellation_hours_notice,
        "max_bookings_per_day": cfg.max_bookings_per_day,
        "email_status": {
            "email_mode": settings.EMAIL_MODE,
            "resend_configured": is_resend_configured(),
            "email_from": settings.EMAIL_FROM,
        },
    }


@router.put("/settings")
def update_hospital_settings(
    payload: HospitalSettingsIn,
    admin: AdminUser = Depends(require_roles("super_admin")),
    db: Session = Depends(get_db),
):
    cfg = get_or_create_hospital_settings(db)
    cfg.hospital_name = payload.hospital_name.strip()
    cfg.logo_url = payload.logo_url.strip()
    cfg.address = payload.address.strip()
    cfg.phone = payload.phone.strip()
    cfg.emergency_phone = payload.emergency_phone.strip()
    cfg.email = payload.email.strip()
    cfg.operating_hours = payload.operating_hours.strip()
    cfg.cancellation_hours_notice = payload.cancellation_hours_notice
    cfg.max_bookings_per_day = payload.max_bookings_per_day
    db.commit()
    _audit(db, admin, "UPDATE_HOSPITAL_SETTINGS", "settings", "1", cfg.hospital_name)
    return {"saved": True}
