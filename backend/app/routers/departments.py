import json
from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.models.department import Department
from app.schemas.department import DepartmentOut

router = APIRouter(prefix="/api/departments", tags=["Departments"])


# Public endpoint returning all medical departments sorted alphabetically.
# Includes a 5-minute public Cache-Control header for faster repeat page loads.
@router.get("", response_model=list[DepartmentOut])
def list_departments(response: Response, db: Session = Depends(get_db)):
    departments = db.query(Department).order_by(Department.name).all()
    response.headers["Cache-Control"] = "public, max-age=300, stale-while-revalidate=60"
    return [
        DepartmentOut(
            id=d.id,
            name=d.name,
            tagline=d.tagline,
            description=d.description,
            image=d.image,
            head_doctor=d.head_doctor,
            treatments=json.loads(d.treatments_json),
        )
        for d in departments
    ]
