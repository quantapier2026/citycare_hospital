from datetime import datetime
import json
import re
import secrets
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Body, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_optional_patient, limiter
from app.models.appointment import Appointment
from app.models.blocked_slot import DoctorBlockedSlot
from app.models.department import Department
from app.models.doctor import Doctor
from app.models.patient import Patient, PatientNotification
from app.schemas.appointment import AppointmentCreate, AppointmentOut, AvailableSlotsOut
from app.services.email_service import send_appointment_email

router = APIRouter(prefix="/api/appointments", tags=["Appointments"])


# Generates a human-readable, collision-resistant appointment ID (`CC-YYYYMMDD-XXXX`).
def _generate_appointment_id(appointment_date: str) -> str:
    compact = appointment_date.replace("-", "")
    suffix = secrets.token_hex(2).upper()
    return f"CC-{compact}-{suffix}"


# Maps an Appointment ORM row plus joined doctor/department names into the public API schema.
def _to_appointment_out(appt: Appointment, doc_name: str, dept_name: str) -> AppointmentOut:
    return AppointmentOut(
        id=appt.id,
        patient_name=appt.patient_name,
        phone=appt.phone,
        email=appt.email,
        doctor_id=appt.doctor_id,
        doctor_name=doc_name,
        department_id=appt.department_id,
        department_name=dept_name,
        appointment_date=appt.appointment_date,
        appointment_time=appt.appointment_time,
        booking_source=appt.booking_source,
        status=appt.status,
        created_at=appt.created_at,
    )


# Returns real-time available and already-booked time slots for a doctor on a given date (IST).
# Excludes past dates, unavailable doctors, active appointments, and admin-blocked slots.
@router.get("/available-slots", response_model=AvailableSlotsOut)
def get_available_slots(
    doctor_id: str = Query(...),
    appointment_date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
    db: Session = Depends(get_db),
):
    today_ist = datetime.now(ZoneInfo("Asia/Kolkata")).date()
    parsed_date = datetime.strptime(appointment_date, "%Y-%m-%d").date()
    if parsed_date < today_ist:
        raise HTTPException(status_code=400, detail="Cannot check slots for a past date")

    doctor = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")

    if not doctor.is_available:
        return AvailableSlotsOut(
            doctor_id=doctor.id,
            doctor_name=doctor.name,
            appointment_date=appointment_date,
            available_slots=[],
            booked_slots=[],
        )

    all_slots: list[str] = json.loads(doctor.available_slots_json)
    booked_rows = (
        db.query(Appointment.appointment_time)
        .filter(
            Appointment.doctor_id == doctor_id,
            Appointment.appointment_date == appointment_date,
            Appointment.status != "cancelled",
        )
        .all()
    )
    booked_slots = [r[0] for r in booked_rows]
    blocks = (
        db.query(DoctorBlockedSlot)
        .filter(
            DoctorBlockedSlot.doctor_id == doctor_id,
            DoctorBlockedSlot.blocked_date == appointment_date,
        )
        .all()
    )
    if any(b.blocked_time is None for b in blocks):
        available_slots = []
    else:
        blocked_times = {b.blocked_time for b in blocks if b.blocked_time}
        available_slots = [s for s in all_slots if s not in booked_slots and s not in blocked_times]

    return AvailableSlotsOut(
        doctor_id=doctor.id,
        doctor_name=doctor.name,
        appointment_date=appointment_date,
        available_slots=available_slots,
        booked_slots=booked_slots,
    )


# Creates a new outpatient appointment (public or auto-linked to a logged-in patient).
# Validates consent, doctor/department match, slot availability, duplicate bookings, and
# relies on the DB partial unique index to reject concurrent double-bookings with HTTP 409.
@router.post("", response_model=AppointmentOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("20/minute")
def create_appointment(
    request: Request,
    payload: AppointmentCreate,
    db: Session = Depends(get_db),
    current_patient: Patient | None = Depends(get_optional_patient),
):
    if not payload.consent_given:
        raise HTTPException(status_code=400, detail="Privacy consent is required")

    doctor = db.query(Doctor).filter(Doctor.id == payload.doctor_id).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")
    if not doctor.is_available:
        raise HTTPException(status_code=400, detail="Doctor is currently unavailable")

    department = db.query(Department).filter(Department.id == payload.department_id).first()
    if not department or doctor.department_id != department.id:
        raise HTTPException(status_code=400, detail="Doctor does not belong to selected department")

    valid_slots: list[str] = json.loads(doctor.available_slots_json)
    if payload.appointment_time not in valid_slots:
        raise HTTPException(status_code=400, detail="Selected time slot is not in doctor's schedule")

    # Prevent duplicate booking by same patient for same doctor & date
    duplicate = (
        db.query(Appointment)
        .filter(
            Appointment.doctor_id == payload.doctor_id,
            Appointment.appointment_date == payload.appointment_date,
            Appointment.status != "cancelled",
            (Appointment.phone == payload.phone) | (Appointment.email == payload.email),
        )
        .first()
    )
    if duplicate:
        raise HTTPException(
            status_code=409,
            detail="You already have an active appointment with this doctor on this date",
        )

    appt = Appointment(
        id=_generate_appointment_id(payload.appointment_date),
        patient_name=payload.patient_name,
        phone=payload.phone,
        email=payload.email,
        doctor_id=doctor.id,
        department_id=department.id,
        appointment_date=payload.appointment_date,
        appointment_time=payload.appointment_time,
        patient_id=current_patient.id if current_patient else None,
        status="confirmed",
    )

    try:
        db.add(appt)
        db.commit()
        db.refresh(appt)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="This time slot was just booked by another patient. Please choose another slot.",
        )

    send_appointment_email(db, appt, "confirmation")
    if current_patient:
        db.add(
            PatientNotification(
                patient_id=current_patient.id,
                appointment_id=appt.id,
                notification_type="booking",
                title=f"Appointment Confirmed ({appt.id})",
                message=f"Your appointment with {doctor.name} ({department.name}) is confirmed for {appt.appointment_date} at {appt.appointment_time} (IST).",
                is_read=False,
            )
        )
        db.commit()
    return _to_appointment_out(appt, doctor.name, department.name)


@router.get("/{appointment_id}", response_model=AppointmentOut)
def get_appointment(appointment_id: str, db: Session = Depends(get_db)):
    appt = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appt:
        raise HTTPException(status_code=404, detail="Appointment not found")
    doc = db.query(Doctor).filter(Doctor.id == appt.doctor_id).first()
    dept = db.query(Department).filter(Department.id == appt.department_id).first()
    return _to_appointment_out(
        appt,
        doc.name if doc else "",
        dept.name if dept else "",
    )


class CancelAppointmentIn(BaseModel):
    verification: str = Field(min_length=4, max_length=150)


@router.post("/{appointment_id}/cancel", response_model=AppointmentOut)
def cancel_appointment(
    appointment_id: str,
    payload: CancelAppointmentIn = Body(...),
    db: Session = Depends(get_db),
):
    appt = db.query(Appointment).filter(Appointment.id == appointment_id).first()
    if not appt:
        raise HTTPException(status_code=404, detail="Appointment not found")
    if appt.status == "cancelled":
        raise HTTPException(status_code=400, detail="Appointment is already cancelled")

    ver = payload.verification.strip().lower()
    ver_digits = re.sub(r"\D", "", ver)
    appt_digits = re.sub(r"\D", "", appt.phone)
    phone_match = len(ver_digits) >= 10 and ver_digits[-10:] == appt_digits[-10:]
    if ver != appt.email.lower() and not phone_match:
        raise HTTPException(
            status_code=403,
            detail="Verification failed: phone number or email does not match this appointment.",
        )

    appt.status = "cancelled"
    db.commit()
    db.refresh(appt)
    send_appointment_email(db, appt, "cancellation")

    doc = db.query(Doctor).filter(Doctor.id == appt.doctor_id).first()
    dept = db.query(Department).filter(Department.id == appt.department_id).first()
    return _to_appointment_out(
        appt,
        doc.name if doc else "",
        dept.name if dept else "",
    )
