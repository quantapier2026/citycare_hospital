# Core Admin router (/api/admin/*):
# Provides role-aware staff login/logout, enhanced dashboard stats, appointment CRUD & CSV export,
# doctor CRUD & leave/slot blocking, department toggles, audit logs, and email notification controls.
import csv
from datetime import datetime, timedelta
import io
import json
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import (
    bearer_scheme,
    create_access_token,
    get_current_admin,
    limiter,
    revoke_token,
    verify_password,
)
from app.models.admin import AdminUser
from app.models.appointment import Appointment
from app.models.audit_log import AdminAuditLog
from app.models.blocked_slot import DoctorBlockedSlot
from app.models.department import Department
from app.models.doctor import Doctor
from app.models.notification import EmailNotification
from app.models.patient import Patient
from app.models.hms import PaymentRecord
from app.schemas.admin import AdminLoginRequest, AdminTokenOut
from app.schemas.appointment import AppointmentOut
from app.services.email_service import (
    get_or_create_settings,
    retry_failed_notification,
    run_due_reminders,
    send_appointment_email,
)

router = APIRouter(prefix="/api/admin", tags=["Admin"])
IST = ZoneInfo("Asia/Kolkata")


def _log_action(db: Session, admin_user: str, action: str, target_type: str, target_id: str, details: str = ""):
    db.add(
        AdminAuditLog(
            admin_username=admin_user,
            action=action,
            target_type=target_type,
            target_id=target_id,
            details=details,
        )
    )
    db.commit()


class StatusUpdateIn(BaseModel):
    status: str = Field(pattern=r"^(pending|confirmed|cancelled|completed)$")


class DoctorUpsertIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    department_id: str
    specialty: str = Field(min_length=2, max_length=150)
    qualification: str = Field(min_length=2, max_length=200)
    experience_years: int = Field(ge=0, le=70)
    consultation_fee: int = Field(ge=0, le=50000)
    profile_image: str = Field(min_length=5, max_length=500)
    bio: str = ""
    languages: list[str] = ["English", "Hindi"]
    consultation_room: str = Field(default="Main OPD Block", max_length=160)
    is_available: bool = True
    available_days: list[str] = ["Mon", "Tue", "Wed", "Thu", "Fri"]
    available_slots: list[str] = ["09:30 AM", "10:30 AM", "11:30 AM", "04:00 PM"]


class DepartmentUpsertIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    tagline: str = Field(min_length=2, max_length=200)
    description: str = Field(min_length=5)
    image: str = Field(min_length=5, max_length=500)
    head_doctor: str = Field(min_length=2, max_length=120)
    treatments: list[str] = []


class BlockSlotIn(BaseModel):
    blocked_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    blocked_time: str | None = None
    reason: str = "Admin blocked"


@router.post("/login", response_model=AdminTokenOut)
@limiter.limit("10/minute")
def admin_login(
    request: Request,
    payload: AdminLoginRequest,
    db: Session = Depends(get_db),
):
    admin = db.query(AdminUser).filter(AdminUser.username == payload.username.strip()).first()
    if not admin or admin.is_active is False or not verify_password(payload.password, admin.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )
    role_val = admin.role or "super_admin"
    token = create_access_token(subject=admin.username, role=role_val)
    _log_action(db, admin.username, "LOGIN", "admin", admin.username, f"role={role_val} logged in")
    return AdminTokenOut(
        access_token=token,
        username=admin.username,
        full_name=admin.full_name or admin.username,
        role=role_val,
        doctor_id=admin.doctor_id,
    )


@router.post("/logout")
def admin_logout(
    credentials=Depends(bearer_scheme),
    admin_user: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    if credentials and credentials.credentials:
        revoke_token(credentials.credentials)
    _log_action(db, admin_user, "LOGOUT", "admin", admin_user, "Admin logged out")
    return {"logged_out": True}


@router.get("/stats")
def get_dashboard_stats(
    range_key: str = Query(default="all", alias="range"),
    date_from: str = Query(default=""),
    date_to: str = Query(default=""),
    _: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    today_date = datetime.now(IST).date()
    today_str = today_date.isoformat()

    start_date_str = ""
    end_date_str = ""
    if range_key == "today":
        start_date_str = end_date_str = today_str
    elif range_key == "7d":
        start_date_str = (today_date - timedelta(days=6)).isoformat()
        end_date_str = today_str
    elif range_key == "30d":
        start_date_str = (today_date - timedelta(days=29)).isoformat()
        end_date_str = today_str
    elif range_key == "90d":
        start_date_str = (today_date - timedelta(days=89)).isoformat()
        end_date_str = today_str
    elif range_key == "custom":
        start_date_str = date_from
        end_date_str = date_to

    appt_q = db.query(Appointment)
    if start_date_str:
        appt_q = appt_q.filter(Appointment.appointment_date >= start_date_str)
    if end_date_str:
        appt_q = appt_q.filter(Appointment.appointment_date <= end_date_str)
    appts = appt_q.all()

    docs = db.query(Doctor).all()
    depts = db.query(Department).all()
    patients = db.query(Patient).all()
    month_prefix = today_str[:7]
    patients_this_month = sum(1 for p in patients if p.created_at.strftime("%Y-%m") == month_prefix)

    reg_by_date: dict[str, int] = {}
    for p in patients:
        d = p.created_at.strftime("%Y-%m-%d")
        reg_by_date[d] = reg_by_date.get(d, 0) + 1

    by_status = {"pending": 0, "confirmed": 0, "cancelled": 0, "completed": 0}
    by_dept_counts: dict[str, int] = {d.name: 0 for d in depts}
    dept_id_to_name = {d.id: d.name for d in depts}
    doc_id_to_name = {d.id: d.name for d in docs}
    by_doctor_counts: dict[str, int] = {}
    by_date: dict[str, int] = {}

    today_count = 0
    for a in appts:
        by_status[a.status] = by_status.get(a.status, 0) + 1
        if a.appointment_date == today_str:
            today_count += 1
        d_name = dept_id_to_name.get(a.department_id, "Other")
        by_dept_counts[d_name] = by_dept_counts.get(d_name, 0) + 1
        doc_name = doc_id_to_name.get(a.doctor_id, a.doctor_id)
        by_doctor_counts[doc_name] = by_doctor_counts.get(doc_name, 0) + 1
        by_date[a.appointment_date] = by_date.get(a.appointment_date, 0) + 1

    paid_records = db.query(PaymentRecord).filter(PaymentRecord.status == "paid").all()
    monthly_revenue = (
        sum(r.amount for r in paid_records if r.created_at.strftime("%Y-%m") == month_prefix)
        if paid_records
        else None
    )

    return {
        "total_patients": len(patients),
        "registered_patients_this_month": patients_this_month,
        "total_appointments": len(appts),
        "today_appointments": today_count,
        "pending_appointments": by_status["pending"],
        "confirmed_appointments": by_status["confirmed"],
        "cancelled_appointments": by_status["cancelled"],
        "completed_appointments": by_status["completed"],
        "total_doctors": len(docs),
        "active_doctors": sum(1 for d in docs if d.is_available),
        "total_departments": len(depts),
        "active_departments": sum(1 for d in depts if d.is_active),
        "monthly_revenue": monthly_revenue,
        "has_payment_records": len(paid_records) > 0,
        "by_department": [{"name": k, "count": v} for k, v in by_dept_counts.items()],
        "by_doctor": [
            {"name": k, "count": v}
            for k, v in sorted(by_doctor_counts.items(), key=lambda x: x[1], reverse=True)[:8]
        ],
        "by_status": [{"status": k, "count": v} for k, v in by_status.items()],
        "over_time": [{"date": k, "count": by_date[k]} for k in sorted(by_date.keys())[-14:]],
        "registration_growth": [
            {"date": k, "count": reg_by_date[k]} for k in sorted(reg_by_date.keys())[-14:]
        ],
    }


@router.get("/appointments", response_model=list[AppointmentOut])
def list_all_appointments(
    search: str | None = Query(default=None),
    date: str | None = Query(default=None),
    doctor_id: str | None = Query(default=None),
    department_id: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=50, ge=1, le=200),
    _: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    query = db.query(Appointment)
    if date:
        query = query.filter(Appointment.appointment_date == date)
    if doctor_id:
        query = query.filter(Appointment.doctor_id == doctor_id)
    if department_id:
        query = query.filter(Appointment.department_id == department_id)
    if status_filter:
        query = query.filter(Appointment.status == status_filter)
    if search:
        like = f"%{search.strip()}%"
        query = query.filter(
            (Appointment.id.ilike(like))
            | (Appointment.patient_name.ilike(like))
            | (Appointment.phone.ilike(like))
            | (Appointment.email.ilike(like))
        )

    rows = (
        query.order_by(Appointment.created_at.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )
    docs = {d.id: d.name for d in db.query(Doctor).all()}
    depts = {d.id: d.name for d in db.query(Department).all()}
    return [
        AppointmentOut(
            id=a.id,
            patient_name=a.patient_name,
            phone=a.phone,
            email=a.email,
            doctor_id=a.doctor_id,
            doctor_name=docs.get(a.doctor_id, ""),
            department_id=a.department_id,
            department_name=depts.get(a.department_id, ""),
            appointment_date=a.appointment_date,
            appointment_time=a.appointment_time,
            booking_source=a.booking_source,
            status=a.status,
            created_at=a.created_at,
        )
        for a in rows
    ]


@router.patch("/appointments/{appointment_id}/status")
def update_appointment_status(
    appointment_id: str,
    payload: StatusUpdateIn,
    admin_user: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    appt = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appt:
        raise HTTPException(status_code=404, detail="Appointment not found")
    old_status = appt.status
    appt.status = payload.status
    db.commit()
    if payload.status == "cancelled" and old_status != "cancelled":
        send_appointment_email(db, appt, "cancellation")
    _log_action(
        db,
        admin_user,
        "UPDATE_STATUS",
        "appointment",
        appt.id,
        f"{old_status} -> {payload.status}",
    )
    return {"id": appt.id, "status": appt.status}


@router.get("/appointments/export")
def export_appointments_csv(
    admin_user: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    rows = db.query(Appointment).order_by(Appointment.created_at.desc()).all()
    docs = {d.id: d.name for d in db.query(Doctor).all()}
    depts = {d.id: d.name for d in db.query(Department).all()}

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        ["Appointment ID", "Patient", "Phone", "Email", "Doctor", "Department", "Date", "Time", "Source", "Status"]
    )
    for a in rows:
        writer.writerow([
            a.id,
            a.patient_name,
            a.phone,
            a.email,
            docs.get(a.doctor_id, ""),
            depts.get(a.department_id, ""),
            a.appointment_date,
            a.appointment_time,
            a.booking_source,
            a.status,
        ])
    _log_action(db, admin_user, "EXPORT_CSV", "appointment", "all", f"Exported {len(rows)} rows")
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=citycare_appointments.csv"},
    )


@router.post("/doctors", status_code=201)
def create_doctor(
    payload: DoctorUpsertIn,
    admin_user: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    if not db.query(Department).filter(Department.id == payload.department_id).first():
        raise HTTPException(status_code=400, detail="Department not found")
    slug = payload.name.lower().replace("dr. ", "").replace("dr ", "").strip()
    slug = "-".join(part for part in slug.split() if part)
    doc_id = f"doc-{slug}"
    if db.query(Doctor).filter(Doctor.id == doc_id).first():
        raise HTTPException(status_code=409, detail="Doctor with this ID already exists")
    doc = Doctor(
        id=doc_id,
        name=payload.name,
        department_id=payload.department_id,
        specialty=payload.specialty,
        qualification=payload.qualification,
        experience_years=payload.experience_years,
        consultation_fee=payload.consultation_fee,
        profile_image=payload.profile_image,
        bio=payload.bio,
        is_available=payload.is_available,
        languages_json=json.dumps(payload.languages),
        consultation_room=payload.consultation_room,
        available_days_json=json.dumps(payload.available_days),
        available_slots_json=json.dumps(payload.available_slots),
    )
    db.add(doc)
    db.commit()
    _log_action(db, admin_user, "CREATE_DOCTOR", "doctor", doc.id, doc.name)
    return {"id": doc.id, "name": doc.name}


@router.put("/doctors/{doctor_id}")
def update_doctor(
    doctor_id: str,
    payload: DoctorUpsertIn,
    admin_user: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Doctor not found")
    if not db.query(Department).filter(Department.id == payload.department_id).first():
        raise HTTPException(status_code=400, detail="Department not found")
    doc.name = payload.name
    doc.department_id = payload.department_id
    doc.specialty = payload.specialty
    doc.qualification = payload.qualification
    doc.experience_years = payload.experience_years
    doc.consultation_fee = payload.consultation_fee
    doc.profile_image = payload.profile_image
    doc.bio = payload.bio
    doc.is_available = payload.is_available
    doc.languages_json = json.dumps(payload.languages)
    doc.consultation_room = payload.consultation_room
    doc.available_days_json = json.dumps(payload.available_days)
    doc.available_slots_json = json.dumps(payload.available_slots)
    db.commit()
    _log_action(db, admin_user, "UPDATE_DOCTOR", "doctor", doc.id, doc.name)
    return {"id": doc.id, "name": doc.name}


@router.delete("/doctors/{doctor_id}")
def delete_or_deactivate_doctor(
    doctor_id: str,
    admin_user: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Doctor not found")
    has_appts = db.query(Appointment).filter(Appointment.doctor_id == doctor_id).first() is not None
    if has_appts:
        doc.is_available = False
        db.commit()
        _log_action(
            db,
            admin_user,
            "DEACTIVATE_DOCTOR",
            "doctor",
            doc.id,
            "Deactivated (existing appointments preserved)",
        )
        return {"id": doc.id, "action": "deactivated", "is_available": False}
    db.query(DoctorBlockedSlot).filter(DoctorBlockedSlot.doctor_id == doctor_id).delete()
    db.delete(doc)
    db.commit()
    _log_action(db, admin_user, "DELETE_DOCTOR", "doctor", doctor_id, doc.name)
    return {"id": doctor_id, "action": "deleted"}


@router.patch("/doctors/{doctor_id}/toggle")
def toggle_doctor(
    doctor_id: str,
    admin_user: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Doctor not found")
    doc.is_available = not doc.is_available
    db.commit()
    _log_action(db, admin_user, "TOGGLE_DOCTOR", "doctor", doc.id, f"is_available={doc.is_available}")
    return {"id": doc.id, "is_available": doc.is_available}


@router.post("/departments", status_code=201)
def create_department(
    payload: DepartmentUpsertIn,
    admin_user: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    dept_id = f"dept-{payload.name.lower().replace(' ', '-')}"
    if db.query(Department).filter(Department.id == dept_id).first():
        raise HTTPException(status_code=409, detail="Department already exists")
    dept = Department(
        id=dept_id,
        name=payload.name,
        tagline=payload.tagline,
        description=payload.description,
        image=payload.image,
        head_doctor=payload.head_doctor,
        treatments_json=json.dumps(payload.treatments),
        is_active=True,
    )
    db.add(dept)
    db.commit()
    _log_action(db, admin_user, "CREATE_DEPARTMENT", "department", dept.id, dept.name)
    return {"id": dept.id, "name": dept.name}


@router.patch("/departments/{dept_id}/toggle")
def toggle_department(
    dept_id: str,
    admin_user: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    dept = db.query(Department).filter(Department.id == dept_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
    dept.is_active = not dept.is_active
    db.commit()
    _log_action(db, admin_user, "TOGGLE_DEPARTMENT", "department", dept.id, f"is_active={dept.is_active}")
    return {"id": dept.id, "is_active": dept.is_active}


@router.get("/doctors/{doctor_id}/blocks")
def list_doctor_blocks(
    doctor_id: str,
    _: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    blocks = (
        db.query(DoctorBlockedSlot)
        .filter(DoctorBlockedSlot.doctor_id == doctor_id)
        .order_by(DoctorBlockedSlot.blocked_date)
        .all()
    )
    return [
        {
            "id": b.id,
            "doctor_id": b.doctor_id,
            "blocked_date": b.blocked_date,
            "blocked_time": b.blocked_time,
            "reason": b.reason,
        }
        for b in blocks
    ]


@router.post("/doctors/{doctor_id}/block", status_code=201)
def block_doctor_slot(
    doctor_id: str,
    payload: BlockSlotIn,
    admin_user: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    # Prevent blocking if confirmed appointments exist
    q = db.query(Appointment).filter(
        Appointment.doctor_id == doctor_id,
        Appointment.appointment_date == payload.blocked_date,
        Appointment.status == "confirmed",
    )
    if payload.blocked_time:
        q = q.filter(Appointment.appointment_time == payload.blocked_time)
    if q.first():
        raise HTTPException(
            status_code=409,
            detail="Cannot block: confirmed appointment(s) already exist for this date/time.",
        )

    block = DoctorBlockedSlot(
        doctor_id=doctor_id,
        blocked_date=payload.blocked_date,
        blocked_time=payload.blocked_time,
        reason=payload.reason,
    )
    db.add(block)
    db.commit()
    db.refresh(block)
    _log_action(
        db,
        admin_user,
        "BLOCK_AVAILABILITY",
        "doctor",
        doctor_id,
        f"{payload.blocked_date} {payload.blocked_time or 'ALL DAY'}",
    )
    return {"id": block.id, "blocked_date": block.blocked_date, "blocked_time": block.blocked_time}


@router.delete("/blocks/{block_id}")
def unblock_slot(
    block_id: int,
    admin_user: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    block = db.query(DoctorBlockedSlot).filter(DoctorBlockedSlot.id == block_id).first()
    if not block:
        raise HTTPException(status_code=404, detail="Block not found")
    db.delete(block)
    db.commit()
    _log_action(db, admin_user, "UNBLOCK_AVAILABILITY", "block", str(block_id), "")
    return {"deleted": True}


@router.get("/audit-logs")
def get_audit_logs(
    _: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    logs = db.query(AdminAuditLog).order_by(AdminAuditLog.created_at.desc()).limit(50).all()
    return [
        {
            "id": l.id,
            "admin_username": l.admin_username,
            "user_role": l.user_role,
            "action": l.action,
            "target_type": l.target_type,
            "target_id": l.target_id,
            "details": l.details,
            "created_at": l.created_at,
        }
        for l in logs
    ]


class NotificationSettingsIn(BaseModel):
    confirmations_enabled: bool
    cancellations_enabled: bool
    reminders_enabled: bool
    reminder_hours_primary: int = Field(ge=1, le=72)
    reminder_hours_secondary: int = Field(ge=1, le=24)


@router.get("/notifications/settings")
def get_notification_settings(
    _: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    cfg = get_or_create_settings(db)
    return {
        "confirmations_enabled": cfg.confirmations_enabled,
        "cancellations_enabled": cfg.cancellations_enabled,
        "reminders_enabled": cfg.reminders_enabled,
        "reminder_hours_primary": cfg.reminder_hours_primary,
        "reminder_hours_secondary": cfg.reminder_hours_secondary,
    }


@router.put("/notifications/settings")
def update_notification_settings(
    payload: NotificationSettingsIn,
    admin_user: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    cfg = get_or_create_settings(db)
    cfg.confirmations_enabled = payload.confirmations_enabled
    cfg.cancellations_enabled = payload.cancellations_enabled
    cfg.reminders_enabled = payload.reminders_enabled
    cfg.reminder_hours_primary = payload.reminder_hours_primary
    cfg.reminder_hours_secondary = payload.reminder_hours_secondary
    db.commit()
    _log_action(db, admin_user, "UPDATE_NOTIFICATION_SETTINGS", "settings", "1", "")
    return payload.model_dump()


@router.get("/notifications")
def list_notifications(
    _: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    rows = db.query(EmailNotification).order_by(EmailNotification.created_at.desc()).limit(100).all()
    return [
        {
            "id": r.id,
            "appointment_id": r.appointment_id,
            "recipient_email": r.recipient_email,
            "notification_type": r.notification_type,
            "subject": r.subject,
            "status": r.status,
            "retry_count": r.retry_count,
            "error_message": r.error_message,
            "created_at": r.created_at,
        }
        for r in rows
    ]


@router.post("/notifications/{notification_id}/retry")
def retry_notification(
    notification_id: int,
    admin_user: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    rec = retry_failed_notification(db, notification_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Notification not found")
    _log_action(db, admin_user, "RETRY_NOTIFICATION", "notification", str(notification_id), rec.status)
    return {"id": rec.id, "status": rec.status, "retry_count": rec.retry_count}


@router.post("/notifications/run-reminders")
def trigger_reminders(
    admin_user: str = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    res = run_due_reminders(db)
    _log_action(db, admin_user, "RUN_REMINDERS", "system", "reminders", f"sent={res['sent']}")
    return res

