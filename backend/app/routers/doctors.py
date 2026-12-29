import json
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from sqlalchemy import asc, desc, or_
from sqlalchemy.orm import Session, joinedload
from app.core.database import get_db
from app.models.department import Department
from app.models.doctor import Doctor
from app.schemas.doctor import DoctorOut
from app.services.availability import compute_doctor_availability

router = APIRouter(prefix="/api/doctors", tags=["Doctors"])


# Converts a Doctor ORM object (with eager-loaded Department) into the DoctorOut API schema.
def _to_doctor_out(doc: Doctor) -> DoctorOut:
    return DoctorOut(
        id=doc.id,
        name=doc.name,
        department_id=doc.department_id,
        department_name=doc.department.name if doc.department else "",
        specialty=doc.specialty,
        qualification=doc.qualification,
        experience_years=doc.experience_years,
        consultation_fee=doc.consultation_fee,
        profile_image=doc.profile_image,
        bio=doc.bio,
        is_available=doc.is_available,
        languages=json.loads(doc.languages_json or "[]"),
        consultation_room=doc.consultation_room or "Main OPD Block",
        available_days=json.loads(doc.available_days_json),
        available_slots=json.loads(doc.available_slots_json),
    )


# Public Doctor Directory endpoint supporting search, department, specialty, experience,
# max fee, availability, day-of-week filtering, and sorting. Uses joinedload to avoid N+1 queries.
@router.get("", response_model=list[DoctorOut])
def list_doctors(
    response: Response,
    department_id: str | None = Query(default=None),
    specialty: str | None = Query(default=None, max_length=150),
    search: str | None = Query(default=None, max_length=120),
    min_experience: int | None = Query(default=None, ge=0, le=80),
    max_fee: int | None = Query(default=None, ge=0, le=100000),
    available_only: bool = Query(default=False),
    day: str | None = Query(default=None, max_length=10),
    sort_by: str | None = Query(
        default=None,
        pattern=r"^(name_asc|experience_asc|experience_desc|fee_asc|fee_desc)$",
    ),
    db: Session = Depends(get_db),
):
    query = (
        db.query(Doctor)
        .options(joinedload(Doctor.department))
        .join(Department, Doctor.department_id == Department.id, isouter=True)
    )
    if department_id and department_id != "all":
        query = query.filter(Doctor.department_id == department_id)
    if specialty and specialty.strip() and specialty != "all":
        query = query.filter(Doctor.specialty.ilike(f"%{specialty.strip()}%"))
    if available_only:
        query = query.filter(Doctor.is_available == True)  # noqa: E712
    if min_experience is not None:
        query = query.filter(Doctor.experience_years >= min_experience)
    if max_fee is not None:
        query = query.filter(Doctor.consultation_fee <= max_fee)
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Doctor.name.ilike(pattern),
                Doctor.specialty.ilike(pattern),
                Doctor.qualification.ilike(pattern),
                Department.name.ilike(pattern),
            )
        )

    order_map = {
        "name_asc": asc(Doctor.name),
        "experience_asc": asc(Doctor.experience_years),
        "experience_desc": desc(Doctor.experience_years),
        "fee_asc": asc(Doctor.consultation_fee),
        "fee_desc": desc(Doctor.consultation_fee),
    }
    order_clause = order_map.get(sort_by or "name_asc", asc(Doctor.name))
    doctors = query.order_by(order_clause, asc(Doctor.name)).all()

    if day and day.strip():
        day_norm = day.strip().lower()[:3]
        doctors = [
            d
            for d in doctors
            if any(d_day.lower().startswith(day_norm) for d_day in json.loads(d.available_days_json))
        ]

    response.headers["Cache-Control"] = "public, max-age=120, stale-while-revalidate=60"
    return [_to_doctor_out(d) for d in doctors]


# Returns a single doctor's full profile by ID (used by /doctors/:doctorId).
@router.get("/{doctor_id}", response_model=DoctorOut)
def get_doctor(doctor_id: str, response: Response, db: Session = Depends(get_db)):
    doc = (
        db.query(Doctor)
        .options(joinedload(Doctor.department))
        .filter(Doctor.id == doctor_id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Doctor not found")
    response.headers["Cache-Control"] = "public, max-age=300, stale-while-revalidate=60"
    return _to_doctor_out(doc)


# Real-time availability endpoint for a specific doctor on a given date (IST).
# Reuses the shared availability helper respecting working days, leave/blocked slots,
# booked appointments, and current IST time.
@router.get("/{doctor_id}/availability")
def get_doctor_availability(
    doctor_id: str,
    date: str = Query(..., pattern=r"^\d{4}-\d{2}-\d{2}$"),
    db: Session = Depends(get_db),
):
    doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Doctor not found")
    result = compute_doctor_availability(db, doc, date)
    if "error" in result:
        raise HTTPException(status_code=result.get("status_code", 400), detail=result["error"])
    return result
