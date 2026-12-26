from datetime import datetime
import re
from zoneinfo import ZoneInfo
from pydantic import BaseModel, Field, field_validator


class AppointmentCreate(BaseModel):
    patient_name: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=7, max_length=25)
    email: str = Field(min_length=5, max_length=150)
    doctor_id: str = Field(min_length=2, max_length=50)
    department_id: str = Field(min_length=2, max_length=50)
    appointment_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    appointment_time: str = Field(min_length=4, max_length=20)
    consent_given: bool = True

    @field_validator("patient_name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Patient name must be at least 2 characters")
        return cleaned

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        digits = re.sub(r"\D", "", v)
        if len(digits) < 10 or len(digits) > 15:
            raise ValueError("Phone number must contain 10 to 15 digits")
        return v.strip()

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", cleaned):
            raise ValueError("Invalid email address")
        return cleaned

    @field_validator("appointment_date")
    @classmethod
    def validate_date_not_past(cls, v: str) -> str:
        today_ist = datetime.now(ZoneInfo("Asia/Kolkata")).date()
        parsed = datetime.strptime(v, "%Y-%m-%d").date()
        if parsed < today_ist:
            raise ValueError("Appointment date cannot be in the past (Asia/Kolkata)")
        return v


class AppointmentOut(BaseModel):
    id: str
    patient_name: str
    phone: str
    email: str
    doctor_id: str
    doctor_name: str
    department_id: str
    department_name: str
    appointment_date: str
    appointment_time: str
    booking_source: str = "website"
    status: str
    created_at: datetime


class AvailableSlotsOut(BaseModel):
    doctor_id: str
    doctor_name: str
    appointment_date: str
    available_slots: list[str]
    booked_slots: list[str]
