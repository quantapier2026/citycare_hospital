import json
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.doctor import Doctor
from app.schemas.doctor import DoctorOut

router = APIRouter(prefix="/api/doctors", tags=["Doctors"])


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
        available_days=json.loads(doc.available_days_json),
        available_slots=json.loads(doc.available_slots_json),
    )


@router.get("", response_model=list[DoctorOut])
def list_doctors(
    department_id: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(Doctor)
    if department_id:
        query = query.filter(Doctor.department_id == department_id)
    doctors = query.order_by(Doctor.name).all()
    return [_to_doctor_out(d) for d in doctors]


@router.get("/{doctor_id}", response_model=DoctorOut)
def get_doctor(doctor_id: str, db: Session = Depends(get_db)):
    doc = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Doctor not found")
    return _to_doctor_out(doc)
