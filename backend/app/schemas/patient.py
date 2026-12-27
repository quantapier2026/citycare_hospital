from datetime import datetime
import re
from zoneinfo import ZoneInfo
from pydantic import BaseModel, Field, field_validator


def normalize_phone_digits(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)
    if len(digits) < 10 or len(digits) > 15:
        raise ValueError("Mobile number must contain 10 to 15 digits")
    return digits[-10:]


def validate_strong_password(password: str) -> str:
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters long")
    if not re.search(r"[A-Za-z]", password):
        raise ValueError("Password must contain at least one letter")
    if not re.search(r"\d", password):
        raise ValueError("Password must contain at least one number")
    return password


class PatientRegisterIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=150)
    phone: str = Field(min_length=10, max_length=25)
    date_of_birth: str = Field(default="", max_length=10)
    gender: str = Field(default="", max_length=30)
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)

    @field_validator("full_name")
    @classmethod
    def check_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters")
        return cleaned

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", cleaned):
            raise ValueError("Please enter a valid email address")
        return cleaned

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        normalize_phone_digits(v)
        return v.strip()

    @field_validator("date_of_birth")
    @classmethod
    def check_dob(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            return ""
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", cleaned):
            raise ValueError("Date of birth must be in YYYY-MM-DD format")
        today = datetime.now(ZoneInfo("Asia/Kolkata")).date()
        dob = datetime.strptime(cleaned, "%Y-%m-%d").date()
        if dob > today:
            raise ValueError("Date of birth cannot be in the future")
        if dob.year < 1900:
            raise ValueError("Please enter a valid date of birth")
        return cleaned

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return validate_strong_password(v)

    @field_validator("confirm_password")
    @classmethod
    def check_confirm(cls, v: str, info) -> str:
        pw = info.data.get("password")
        if pw is not None and v != pw:
            raise ValueError("Passwords do not match")
        return v


class PatientRegisterOut(BaseModel):
    patient_id: str
    full_name: str
    email: str
    email_verified: bool
    email_sent: bool
    resend_cooldown_seconds: int
    message: str
    error: str | None = None


class SendEmailOTPIn(BaseModel):
    email: str = Field(min_length=5, max_length=150)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", cleaned):
            raise ValueError("Please enter a valid email address")
        return cleaned


class VerifyEmailOTPIn(BaseModel):
    email: str = Field(min_length=5, max_length=150)
    otp: str = Field(pattern=r"^\d{6}$")

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", cleaned):
            raise ValueError("Please enter a valid email address")
        return cleaned


class VerificationStatusOut(BaseModel):
    exists: bool
    email_verified: bool
    cooldown_seconds: int
    email_configured: bool


class ChangeVerificationEmailIn(BaseModel):
    current_email: str = Field(min_length=5, max_length=150)
    new_email: str = Field(min_length=5, max_length=150)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("current_email", "new_email")
    @classmethod
    def check_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", cleaned):
            raise ValueError("Please enter a valid email address")
        return cleaned


class PatientLoginIn(BaseModel):
    identifier: str = Field(min_length=3, max_length=150)  # Email or mobile number
    password: str = Field(min_length=1, max_length=128)


class PatientForgotPasswordIn(BaseModel):
    email: str = Field(min_length=5, max_length=150)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", cleaned):
            raise ValueError("Please enter a valid email address")
        return cleaned


class PatientResetPasswordIn(BaseModel):
    token: str = Field(min_length=10, max_length=256)
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def check_pw(cls, v: str) -> str:
        return validate_strong_password(v)

    @field_validator("confirm_password")
    @classmethod
    def check_confirm(cls, v: str, info) -> str:
        pw = info.data.get("new_password")
        if pw is not None and v != pw:
            raise ValueError("Passwords do not match")
        return v


class PatientVerifyEmailIn(BaseModel):
    token: str = Field(min_length=10, max_length=256)


class PatientProfileOut(BaseModel):
    id: str
    full_name: str
    email: str
    phone: str
    date_of_birth: str
    gender: str
    email_verified: bool
    email_reminders_enabled: bool
    in_app_notifications_enabled: bool
    marketing_updates_enabled: bool
    created_at: datetime


class PatientAuthOut(BaseModel):
    access_token: str
    patient: PatientProfileOut
    dev_verification_token: str | None = None


class PatientProfileUpdateIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=150)
    phone: str = Field(min_length=10, max_length=25)
    date_of_birth: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    gender: str = Field(default="", max_length=30)
    current_password: str | None = Field(default=None, max_length=128)

    @field_validator("full_name")
    @classmethod
    def check_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters")
        return cleaned

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", cleaned):
            raise ValueError("Please enter a valid email address")
        return cleaned

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v: str) -> str:
        normalize_phone_digits(v)
        return v.strip()

    @field_validator("date_of_birth")
    @classmethod
    def check_dob(cls, v: str) -> str:
        today = datetime.now(ZoneInfo("Asia/Kolkata")).date()
        dob = datetime.strptime(v, "%Y-%m-%d").date()
        if dob > today:
            raise ValueError("Date of birth cannot be in the future")
        if dob.year < 1900:
            raise ValueError("Please enter a valid date of birth")
        return v


class PatientPasswordChangeIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def check_pw(cls, v: str) -> str:
        return validate_strong_password(v)

    @field_validator("confirm_password")
    @classmethod
    def check_confirm(cls, v: str, info) -> str:
        pw = info.data.get("new_password")
        if pw is not None and v != pw:
            raise ValueError("Passwords do not match")
        return v


class PatientNotificationPreferencesIn(BaseModel):
    email_reminders_enabled: bool
    in_app_notifications_enabled: bool
    marketing_updates_enabled: bool


class PatientBookAppointmentIn(BaseModel):
    doctor_id: str = Field(min_length=2, max_length=50)
    department_id: str = Field(min_length=2, max_length=50)
    appointment_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    appointment_time: str = Field(min_length=4, max_length=20)
    consent_given: bool = True

    @field_validator("appointment_date")
    @classmethod
    def check_date(cls, v: str) -> str:
        today_ist = datetime.now(ZoneInfo("Asia/Kolkata")).date()
        parsed = datetime.strptime(v, "%Y-%m-%d").date()
        if parsed < today_ist:
            raise ValueError("Appointment date cannot be in the past (Asia/Kolkata)")
        return v


class PatientRescheduleIn(BaseModel):
    appointment_date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    appointment_time: str = Field(min_length=4, max_length=20)

    @field_validator("appointment_date")
    @classmethod
    def check_date(cls, v: str) -> str:
        today_ist = datetime.now(ZoneInfo("Asia/Kolkata")).date()
        parsed = datetime.strptime(v, "%Y-%m-%d").date()
        if parsed < today_ist:
            raise ValueError("New appointment date cannot be in the past (Asia/Kolkata)")
        return v


class PatientAppointmentOut(BaseModel):
    id: str
    patient_id: str | None
    patient_name: str
    phone: str
    email: str
    doctor_id: str
    doctor_name: str
    doctor_image: str
    doctor_specialty: str
    consultation_room: str
    consultation_fee: int
    department_id: str
    department_name: str
    appointment_date: str
    appointment_time: str
    booking_source: str
    status: str
    can_cancel: bool
    can_reschedule: bool
    created_at: datetime


class PatientNotificationOut(BaseModel):
    id: int
    appointment_id: str | None
    notification_type: str
    title: str
    message: str
    is_read: bool
    created_at: datetime


class PatientNotificationsListOut(BaseModel):
    unread_count: int
    items: list[PatientNotificationOut]


class PatientDashboardStats(BaseModel):
    upcoming: int
    total: int
    completed: int
    cancelled: int


class PatientDashboardOut(BaseModel):
    patient: PatientProfileOut
    stats: PatientDashboardStats
    upcoming_appointments: list[PatientAppointmentOut]
    recent_activity: list[PatientAppointmentOut]
    unread_notifications_count: int
    recent_notifications: list[PatientNotificationOut]
