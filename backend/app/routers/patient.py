# Patient Portal router (/api/patient/*):
# Handles registration, Resend Email OTP verification, login/logout with server-side
# session revocation, password reset, dashboard KPIs, IDOR-protected appointment booking,
# cancellation, rescheduling, profile updates, and in-portal notifications.
from datetime import datetime, timedelta, timezone
import json
import secrets
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    PATIENT_COOKIE_NAME,
    bearer_scheme,
    create_patient_token,
    get_current_patient,
    get_patient_session_from_request,
    hash_password,
    hash_token,
    limiter,
    revoke_token,
    verify_password,
)
from app.models.appointment import Appointment
from app.models.blocked_slot import DoctorBlockedSlot
from app.models.department import Department
from app.models.doctor import Doctor
from app.models.notification import EmailNotification
from app.models.patient import (
    EmailVerificationOTP,
    PasswordResetToken,
    Patient,
    PatientAuditLog,
    PatientNotification,
    PatientSession,
)
from app.schemas.patient import (
    ChangeVerificationEmailIn,
    PatientAppointmentOut,
    PatientAuthOut,
    PatientBookAppointmentIn,
    PatientDashboardOut,
    PatientDashboardStats,
    PatientForgotPasswordIn,
    PatientLoginIn,
    PatientNotificationOut,
    PatientNotificationPreferencesIn,
    PatientNotificationsListOut,
    PatientPasswordChangeIn,
    PatientProfileOut,
    PatientProfileUpdateIn,
    PatientRegisterIn,
    PatientRegisterOut,
    PatientRescheduleIn,
    PatientResetPasswordIn,
    PatientVerifyEmailIn,
    SendEmailOTPIn,
    VerificationStatusOut,
    VerifyEmailOTPIn,
    normalize_phone_digits,
)
from app.services.email_service import safe_send_appointment_email, send_appointment_email
from app.services.resend_service import (
    OTP_EXPIRY_MINUTES,
    OTP_MAX_ATTEMPTS,
    OTP_RESEND_COOLDOWN_SECONDS,
    generate_otp,
    hash_otp,
    is_resend_configured,
    send_otp_email_via_resend,
    verify_otp_hash,
)

router = APIRouter(prefix="/api/patient", tags=["Patient Portal"])
IST = ZoneInfo("Asia/Kolkata")


def _client_ip(request: Request) -> str:
    return request.client.host if request.client else ""


def _log_patient_action(
    db: Session,
    patient_id: str | None,
    action: str,
    target_type: str,
    target_id: str,
    details: str = "",
    ip_address: str = "",
) -> None:
    db.add(
        PatientAuditLog(
            patient_id=patient_id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            details=details,
            ip_address=ip_address[:64],
        )
    )
    db.commit()


def _create_notification(
    db: Session,
    patient_id: str,
    notification_type: str,
    title: str,
    message: str,
    appointment_id: str | None = None,
) -> PatientNotification:
    notif = PatientNotification(
        patient_id=patient_id,
        appointment_id=appointment_id,
        notification_type=notification_type,
        title=title,
        message=message,
        is_read=False,
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)
    return notif


def _set_auth_cookie(response: Response, token: str) -> None:
    is_prod = settings.EMAIL_MODE == "smtp"
    response.set_cookie(
        key=PATIENT_COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        secure=is_prod,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )


def _clear_auth_cookie(response: Response) -> None:
    response.delete_cookie(key=PATIENT_COOKIE_NAME, path="/")


def _to_profile_out(patient: Patient) -> PatientProfileOut:
    return PatientProfileOut(
        id=patient.id,
        full_name=patient.full_name,
        email=patient.email,
        phone=patient.phone,
        date_of_birth=patient.date_of_birth,
        gender=patient.gender,
        email_verified=patient.email_verified,
        email_reminders_enabled=patient.email_reminders_enabled,
        in_app_notifications_enabled=patient.in_app_notifications_enabled,
        marketing_updates_enabled=patient.marketing_updates_enabled,
        created_at=patient.created_at,
    )


def _is_future_or_today(appt_date: str) -> bool:
    today_ist = datetime.now(IST).date()
    try:
        parsed = datetime.strptime(appt_date, "%Y-%m-%d").date()
        return parsed >= today_ist
    except ValueError:
        return False


def _to_patient_appt_out(
    appt: Appointment,
    doctor: Doctor | None,
    department: Department | None,
) -> PatientAppointmentOut:
    is_active = appt.status in ("confirmed", "pending")
    is_upcoming = is_active and _is_future_or_today(appt.appointment_date)
    return PatientAppointmentOut(
        id=appt.id,
        patient_id=appt.patient_id,
        patient_name=appt.patient_name,
        phone=appt.phone,
        email=appt.email,
        doctor_id=appt.doctor_id,
        doctor_name=doctor.name if doctor else "Specialist",
        doctor_image=doctor.profile_image if doctor else "",
        doctor_specialty=doctor.specialty if doctor else "",
        consultation_room=doctor.consultation_room if doctor else "Main OPD Block",
        consultation_fee=doctor.consultation_fee if doctor else 0,
        department_id=appt.department_id,
        department_name=department.name if department else "",
        appointment_date=appt.appointment_date,
        appointment_time=appt.appointment_time,
        booking_source=appt.booking_source,
        status=appt.status,
        can_cancel=is_upcoming,
        can_reschedule=is_upcoming,
        created_at=appt.created_at,
    )


def _to_notif_out(n: PatientNotification) -> PatientNotificationOut:
    return PatientNotificationOut(
        id=n.id,
        appointment_id=n.appointment_id,
        notification_type=n.notification_type,
        title=n.title,
        message=n.message,
        is_read=n.is_read,
        created_at=n.created_at,
    )


def _generate_appointment_id(appointment_date: str) -> str:
    compact = appointment_date.replace("-", "")
    suffix = secrets.token_hex(2).upper()
    return f"CC-{compact}-{suffix}"


def _create_session_and_token(
    db: Session,
    patient: Patient,
    request: Request,
    response: Response,
) -> str:
    jti = secrets.token_hex(24)
    token, expires_at = create_patient_token(patient.id, jti)
    session = PatientSession(
        id=jti,
        patient_id=patient.id,
        expires_at=expires_at,
        revoked=False,
        user_agent=(request.headers.get("user-agent") or "")[:250],
        ip_address=_client_ip(request)[:64],
    )
    db.add(session)
    db.commit()
    _set_auth_cookie(response, token)
    return token


def _check_slot_available(
    db: Session,
    doctor: Doctor,
    appointment_date: str,
    appointment_time: str,
    exclude_appointment_id: str | None = None,
) -> None:
    if not doctor.is_available:
        raise HTTPException(status_code=400, detail="Doctor is currently unavailable")

    valid_slots: list[str] = json.loads(doctor.available_slots_json)
    if appointment_time not in valid_slots:
        raise HTTPException(status_code=400, detail="Selected time slot is not in doctor's schedule")

    blocks = (
        db.query(DoctorBlockedSlot)
        .filter(
            DoctorBlockedSlot.doctor_id == doctor.id,
            DoctorBlockedSlot.blocked_date == appointment_date,
        )
        .all()
    )
    if any(b.blocked_time is None or b.blocked_time == appointment_time for b in blocks):
        raise HTTPException(
            status_code=409,
            detail="This time slot is blocked by the hospital. Please select another slot.",
        )

    q = db.query(Appointment).filter(
        Appointment.doctor_id == doctor.id,
        Appointment.appointment_date == appointment_date,
        Appointment.appointment_time == appointment_time,
        Appointment.status != "cancelled",
    )
    if exclude_appointment_id:
        q = q.filter(Appointment.id != exclude_appointment_id)
    if q.first():
        raise HTTPException(
            status_code=409,
            detail="This time slot is already booked. Please choose another available slot.",
        )


def _get_patient_appointments_enriched(
    db: Session, patient_id: str
) -> list[PatientAppointmentOut]:
    rows = (
        db.query(Appointment)
        .filter(Appointment.patient_id == patient_id)
        .order_by(Appointment.appointment_date.desc(), Appointment.created_at.desc())
        .all()
    )
    if not rows:
        return []
    doc_ids = {r.doctor_id for r in rows}
    dept_ids = {r.department_id for r in rows}
    docs = {d.id: d for d in db.query(Doctor).filter(Doctor.id.in_(doc_ids)).all()}
    depts = {d.id: d for d in db.query(Department).filter(Department.id.in_(dept_ids)).all()}
    return [_to_patient_appt_out(r, docs.get(r.doctor_id), depts.get(r.department_id)) for r in rows]


# ---------------- AUTH ENDPOINTS ----------------


def _get_resend_cooldown_remaining(db: Session, patient_id: str) -> int:
    latest = (
        db.query(EmailVerificationOTP)
        .filter(EmailVerificationOTP.patient_id == patient_id)
        .order_by(EmailVerificationOTP.created_at.desc(), EmailVerificationOTP.id.desc())
        .first()
    )
    if not latest:
        return 0
    created = latest.created_at
    if created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    elapsed = (datetime.now(timezone.utc) - created).total_seconds()
    remaining = int(OTP_RESEND_COOLDOWN_SECONDS - elapsed)
    return max(0, remaining)


def _issue_and_send_otp(
    db: Session,
    patient: Patient,
    ip_address: str = "",
) -> tuple[bool, str | None, int]:
    """Invalidate previous OTPs, store new hashed OTP, and send via Resend.

    Returns (email_sent, error_message, cooldown_seconds).
    Never logs or returns the raw OTP.
    """
    now_utc = datetime.now(timezone.utc)
    db.query(EmailVerificationOTP).filter(
        EmailVerificationOTP.patient_id == patient.id,
        EmailVerificationOTP.used == False,  # noqa: E712
        EmailVerificationOTP.invalidated == False,  # noqa: E712
    ).update({"invalidated": True})

    otp = generate_otp()
    otp_record = EmailVerificationOTP(
        patient_id=patient.id,
        email=patient.email.lower(),
        otp_hash=hash_otp(otp, patient.id, patient.email),
        expires_at=now_utc + timedelta(minutes=OTP_EXPIRY_MINUTES),
        attempts=0,
        used=False,
        invalidated=False,
    )
    db.add(otp_record)
    db.commit()
    db.refresh(otp_record)

    first_name = patient.full_name.split()[0] if patient.full_name else "Patient"
    sent, message_id, err = send_otp_email_via_resend(patient.email, first_name, otp)

    if not sent:
        # Remove the unsent OTP record so the user isn't locked out by a cooldown on provider failure
        db.delete(otp_record)
        db.commit()
        _log_patient_action(
            db,
            patient.id,
            "EMAIL_OTP_SEND_FAILED",
            "patient",
            patient.id,
            err or "Resend delivery failed",
            ip_address,
        )
        return False, err or "Failed to send verification email.", 0

    _log_patient_action(
        db,
        patient.id,
        "EMAIL_OTP_SENT",
        "patient",
        patient.id,
        f"Resend message accepted (id={message_id})",
        ip_address,
    )
    return True, None, OTP_RESEND_COOLDOWN_SECONDS


def _register_patient_impl(
    request: Request,
    payload: PatientRegisterIn,
    db: Session,
) -> PatientRegisterOut:
    digits = normalize_phone_digits(payload.phone)
    if db.query(Patient).filter(Patient.email == payload.email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )
    if db.query(Patient).filter(Patient.phone_digits == digits).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this mobile number already exists.",
        )

    patient = Patient(
        id=f"PAT-{secrets.token_hex(6).upper()}",
        full_name=payload.full_name,
        email=payload.email,
        phone=payload.phone,
        phone_digits=digits,
        date_of_birth=payload.date_of_birth,
        gender=payload.gender.strip(),
        hashed_password=hash_password(payload.password),
        email_verified=False,
        is_active=True,
    )
    db.add(patient)
    try:
        db.commit()
        db.refresh(patient)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email or mobile number is already registered.",
        )

    _log_patient_action(
        db,
        patient.id,
        "REGISTER_PENDING_VERIFICATION",
        "patient",
        patient.id,
        "Patient registered; awaiting email OTP verification",
        _client_ip(request),
    )

    email_sent, send_err, cooldown = _issue_and_send_otp(db, patient, _client_ip(request))
    if email_sent:
        message = "Account created. A 6-digit verification code has been sent to your email address."
    else:
        message = send_err or "Account created, but we could not send the verification email. Please try again."

    return PatientRegisterOut(
        patient_id=patient.id,
        full_name=patient.full_name,
        email=patient.email,
        email_verified=False,
        email_sent=email_sent,
        resend_cooldown_seconds=cooldown,
        message=message,
        error=send_err if not email_sent else None,
    )


@router.post("/register", response_model=PatientRegisterOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("10/minute")
def register_patient_v2(
    request: Request,
    payload: PatientRegisterIn,
    db: Session = Depends(get_db),
):
    return _register_patient_impl(request, payload, db)


@router.post("/auth/register", response_model=PatientRegisterOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("10/minute")
def register_patient(
    request: Request,
    payload: PatientRegisterIn,
    db: Session = Depends(get_db),
):
    return _register_patient_impl(request, payload, db)


@router.post("/send-email-otp")
@limiter.limit("6/minute")
def send_email_otp(
    request: Request,
    payload: SendEmailOTPIn,
    db: Session = Depends(get_db),
):
    patient = db.query(Patient).filter(Patient.email == payload.email).first()
    if not patient:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No patient account found with that email address.",
        )
    if patient.email_verified:
        return {
            "email_sent": False,
            "already_verified": True,
            "resend_cooldown_seconds": 0,
            "message": "Your email address is already verified. You can sign in now.",
        }

    cooldown = _get_resend_cooldown_remaining(db, patient.id)
    if cooldown > 0:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Please wait {cooldown} seconds before requesting a new verification code.",
        )

    sent, err, next_cooldown = _issue_and_send_otp(db, patient, _client_ip(request))
    if not sent:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=err or "Could not send verification email via Resend. Please try again later.",
        )

    return {
        "email_sent": True,
        "already_verified": False,
        "resend_cooldown_seconds": next_cooldown,
        "expires_in_minutes": OTP_EXPIRY_MINUTES,
        "message": "A new 6-digit verification code has been sent to your email address.",
    }


@router.post("/verify-email-otp", response_model=PatientAuthOut)
@limiter.limit("15/minute")
def verify_email_otp(
    request: Request,
    response: Response,
    payload: VerifyEmailOTPIn,
    db: Session = Depends(get_db),
):
    patient = db.query(Patient).filter(Patient.email == payload.email).first()
    if not patient:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No patient account found with that email address.",
        )
    if patient.email_verified:
        token = _create_session_and_token(db, patient, request, response)
        return PatientAuthOut(access_token=token, patient=_to_profile_out(patient))

    otp_rec = (
        db.query(EmailVerificationOTP)
        .filter(
            EmailVerificationOTP.patient_id == patient.id,
            EmailVerificationOTP.email == patient.email.lower(),
            EmailVerificationOTP.used == False,  # noqa: E712
            EmailVerificationOTP.invalidated == False,  # noqa: E712
        )
        .order_by(EmailVerificationOTP.created_at.desc(), EmailVerificationOTP.id.desc())
        .first()
    )
    if not otp_rec:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active verification code found. Please request a new OTP.",
        )

    exp = otp_rec.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp <= datetime.now(timezone.utc):
        otp_rec.invalidated = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This verification code has expired. Please request a new OTP.",
        )

    if otp_rec.attempts >= OTP_MAX_ATTEMPTS:
        otp_rec.invalidated = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many incorrect attempts. Please request a new verification code.",
        )

    if not verify_otp_hash(payload.otp, patient.id, patient.email, otp_rec.otp_hash):
        otp_rec.attempts += 1
        remaining = max(0, OTP_MAX_ATTEMPTS - otp_rec.attempts)
        if otp_rec.attempts >= OTP_MAX_ATTEMPTS:
            otp_rec.invalidated = True
        db.commit()
        _log_patient_action(
            db,
            patient.id,
            "EMAIL_OTP_FAILED",
            "patient",
            patient.id,
            f"Incorrect OTP attempt ({otp_rec.attempts}/{OTP_MAX_ATTEMPTS})",
            _client_ip(request),
        )
        if remaining == 0:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Maximum incorrect attempts reached. Please request a new verification code.",
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Incorrect verification code. {remaining} attempt{'s' if remaining != 1 else ''} remaining.",
        )

    # Verification succeeded!
    otp_rec.used = True
    patient.email_verified = True
    patient.email_verification_token_hash = None
    db.commit()
    db.refresh(patient)

    _create_notification(
        db,
        patient.id,
        "announcement",
        "Welcome to CityCare Patient Portal",
        "Your email address has been verified and your account is now active. You can book appointments, reschedule visits, and receive reminders.",
    )
    _log_patient_action(
        db,
        patient.id,
        "EMAIL_VERIFIED_OTP",
        "patient",
        patient.id,
        "Email verified via 6-digit OTP; account activated",
        _client_ip(request),
    )

    token = _create_session_and_token(db, patient, request, response)
    return PatientAuthOut(access_token=token, patient=_to_profile_out(patient))


@router.get("/verification-status", response_model=VerificationStatusOut)
@limiter.limit("30/minute")
def get_verification_status(
    request: Request,
    email: str = Query(..., min_length=5, max_length=150),
    db: Session = Depends(get_db),
):
    cleaned = email.strip().lower()
    patient = db.query(Patient).filter(Patient.email == cleaned).first()
    if not patient:
        return VerificationStatusOut(
            exists=False,
            email_verified=False,
            cooldown_seconds=0,
            email_configured=is_resend_configured(),
        )
    cooldown = 0 if patient.email_verified else _get_resend_cooldown_remaining(db, patient.id)
    return VerificationStatusOut(
        exists=True,
        email_verified=patient.email_verified,
        cooldown_seconds=cooldown,
        email_configured=is_resend_configured(),
    )


@router.post("/change-verification-email", response_model=PatientRegisterOut)
@limiter.limit("5/minute")
def change_verification_email(
    request: Request,
    payload: ChangeVerificationEmailIn,
    db: Session = Depends(get_db),
):
    patient = db.query(Patient).filter(Patient.email == payload.current_email).first()
    if not patient or not verify_password(payload.password, patient.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid current email or password.",
        )
    if patient.email_verified:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This account is already verified. Update your email from My Profile.",
        )
    if payload.new_email == patient.email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New email address must be different from the current email address.",
        )
    if db.query(Patient).filter(Patient.email == payload.new_email, Patient.id != patient.id).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="That email address is already registered to another account.",
        )

    patient.email = payload.new_email
    db.commit()
    db.refresh(patient)

    email_sent, send_err, cooldown = _issue_and_send_otp(db, patient, _client_ip(request))
    return PatientRegisterOut(
        patient_id=patient.id,
        full_name=patient.full_name,
        email=patient.email,
        email_verified=False,
        email_sent=email_sent,
        resend_cooldown_seconds=cooldown,
        message=(
            "Email updated. A new 6-digit verification code has been sent."
            if email_sent
            else (send_err or "Email updated, but failed to send the verification code.")
        ),
        error=send_err if not email_sent else None,
    )


@router.post("/auth/login", response_model=PatientAuthOut)
@limiter.limit("10/minute")
def login_patient(
    request: Request,
    response: Response,
    payload: PatientLoginIn,
    db: Session = Depends(get_db),
):
    raw_id = payload.identifier.strip()
    patient: Patient | None = None
    if "@" in raw_id:
        patient = db.query(Patient).filter(Patient.email == raw_id.lower()).first()
    else:
        try:
            digits = normalize_phone_digits(raw_id)
            patient = db.query(Patient).filter(Patient.phone_digits == digits).first()
        except ValueError:
            patient = None

    if not patient or not patient.is_active or not verify_password(payload.password, patient.hashed_password):
        _log_patient_action(
            db,
            patient.id if patient else None,
            "LOGIN_FAILED",
            "patient",
            patient.id if patient else "unknown",
            "Invalid login attempt",
            _client_ip(request),
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email/mobile number or password.",
        )

    if not patient.email_verified:
        _log_patient_action(
            db,
            patient.id,
            "LOGIN_BLOCKED_UNVERIFIED",
            "patient",
            patient.id,
            "Login blocked until email OTP verification is completed",
            _client_ip(request),
        )
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"EMAIL_NOT_VERIFIED:{patient.email}",
        )

    token = _create_session_and_token(db, patient, request, response)
    _log_patient_action(
        db,
        patient.id,
        "LOGIN",
        "patient",
        patient.id,
        "Patient logged in",
        _client_ip(request),
    )
    return PatientAuthOut(access_token=token, patient=_to_profile_out(patient))


@router.post("/auth/logout")
def logout_patient(
    request: Request,
    response: Response,
    credentials=Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    patient, session, token = get_patient_session_from_request(request, credentials, db)
    if session:
        session.revoked = True
        db.commit()
    if token:
        revoke_token(token)
    if patient:
        _log_patient_action(
            db,
            patient.id,
            "LOGOUT",
            "patient",
            patient.id,
            "Patient logged out",
            _client_ip(request),
        )
    _clear_auth_cookie(response)
    return {"logged_out": True}


@router.post("/auth/verify-email")
@limiter.limit("15/minute")
def verify_email(
    request: Request,
    payload: PatientVerifyEmailIn,
    db: Session = Depends(get_db),
):
    token_h = hash_token(payload.token)
    patient = (
        db.query(Patient)
        .filter(Patient.email_verification_token_hash == token_h)
        .first()
    )
    if not patient:
        raise HTTPException(status_code=400, detail="Invalid or expired verification token.")
    patient.email_verified = True
    patient.email_verification_token_hash = None
    db.commit()
    _log_patient_action(
        db,
        patient.id,
        "EMAIL_VERIFIED",
        "patient",
        patient.id,
        "Patient email verified",
        _client_ip(request),
    )
    return {"verified": True}


@router.post("/auth/forgot-password")
@limiter.limit("5/minute")
def forgot_password(
    request: Request,
    payload: PatientForgotPasswordIn,
    db: Session = Depends(get_db),
):
    patient = db.query(Patient).filter(Patient.email == payload.email).first()
    dev_reset_token: str | None = None

    if patient and patient.is_active:
        raw_token = secrets.token_urlsafe(32)
        reset_rec = PasswordResetToken(
            patient_id=patient.id,
            token_hash=hash_token(raw_token),
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
            used=False,
        )
        db.add(reset_rec)
        # Store preview email record so dev mode mirrors real email delivery
        db.add(
            EmailNotification(
                appointment_id="PORTAL-RESET",
                recipient_email=patient.email,
                notification_type="password_reset",
                subject="Reset your CityCare Patient Portal password",
                html_body=f"<p>Hello {patient.full_name},</p><p>Use this reset token within 30 minutes: <strong>{raw_token}</strong></p>",
                status="sent_dev_preview" if settings.EMAIL_MODE == "dev" else "queued",
                sent_at=datetime.now(timezone.utc),
            )
        )
        db.commit()
        _log_patient_action(
            db,
            patient.id,
            "PASSWORD_RESET_REQUESTED",
            "patient",
            patient.id,
            "Password reset requested",
            _client_ip(request),
        )
        if settings.EMAIL_MODE == "dev":
            dev_reset_token = raw_token

    resp = {
        "message": "If an account exists for that email address, a password reset link/token has been issued."
    }
    if dev_reset_token:
        resp["dev_reset_token"] = dev_reset_token
    return resp


@router.post("/auth/reset-password")
@limiter.limit("10/minute")
def reset_password(
    request: Request,
    payload: PatientResetPasswordIn,
    db: Session = Depends(get_db),
):
    token_h = hash_token(payload.token.strip())
    rec = (
        db.query(PasswordResetToken)
        .filter(
            PasswordResetToken.token_hash == token_h,
            PasswordResetToken.used == False,  # noqa: E712
        )
        .first()
    )
    if not rec:
        raise HTTPException(status_code=400, detail="Invalid or already used reset token.")

    exp = rec.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp <= datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Reset token has expired. Please request a new one.")

    patient = db.query(Patient).filter(Patient.id == rec.patient_id).first()
    if not patient or not patient.is_active:
        raise HTTPException(status_code=400, detail="Invalid reset request.")

    patient.hashed_password = hash_password(payload.new_password)
    rec.used = True
    # Revoke all active sessions on password reset
    db.query(PatientSession).filter(PatientSession.patient_id == patient.id).update(
        {"revoked": True}
    )
    db.commit()

    _create_notification(
        db,
        patient.id,
        "security",
        "Password Changed Successfully",
        "Your CityCare Patient Portal password was reset. All previous sessions have been signed out for your security.",
    )
    _log_patient_action(
        db,
        patient.id,
        "PASSWORD_RESET_COMPLETED",
        "patient",
        patient.id,
        "Password reset completed; all sessions revoked",
        _client_ip(request),
    )
    return {"reset": True, "message": "Password updated. You can now log in with your new password."}


# ---------------- PROFILE ENDPOINTS ----------------


@router.get("/me", response_model=PatientProfileOut)
def get_me(patient: Patient = Depends(get_current_patient)):
    return _to_profile_out(patient)


@router.put("/me", response_model=PatientProfileOut)
def update_me(
    request: Request,
    payload: PatientProfileUpdateIn,
    patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    new_digits = normalize_phone_digits(payload.phone)
    email_changed = payload.email != patient.email
    phone_changed = new_digits != patient.phone_digits

    if email_changed or phone_changed:
        if not payload.current_password or not verify_password(
            payload.current_password, patient.hashed_password
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Please enter your current password to change your email address or mobile number.",
            )

    if email_changed:
        exists = db.query(Patient).filter(Patient.email == payload.email, Patient.id != patient.id).first()
        if exists:
            raise HTTPException(status_code=409, detail="This email address is already in use.")

    if phone_changed:
        exists = (
            db.query(Patient)
            .filter(Patient.phone_digits == new_digits, Patient.id != patient.id)
            .first()
        )
        if exists:
            raise HTTPException(status_code=409, detail="This mobile number is already in use.")

    patient.full_name = payload.full_name
    patient.date_of_birth = payload.date_of_birth
    patient.gender = payload.gender.strip()
    if email_changed:
        patient.email = payload.email
        patient.email_verified = False
    if phone_changed:
        patient.phone = payload.phone
        patient.phone_digits = new_digits

    db.commit()
    db.refresh(patient)
    _log_patient_action(
        db,
        patient.id,
        "PROFILE_UPDATED",
        "patient",
        patient.id,
        f"Profile updated (email_changed={email_changed}, phone_changed={phone_changed})",
        _client_ip(request),
    )
    if email_changed or phone_changed:
        _create_notification(
            db,
            patient.id,
            "security",
            "Contact Information Updated",
            "Your account email or mobile number was updated after password verification.",
        )
    return _to_profile_out(patient)


@router.post("/me/change-password")
def change_password(
    request: Request,
    payload: PatientPasswordChangeIn,
    patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, patient.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Current password is incorrect.",
        )
    patient.hashed_password = hash_password(payload.new_password)
    db.commit()
    _create_notification(
        db,
        patient.id,
        "security",
        "Account Password Updated",
        "Your portal password was successfully changed.",
    )
    _log_patient_action(
        db,
        patient.id,
        "PASSWORD_CHANGED",
        "patient",
        patient.id,
        "Patient changed account password",
        _client_ip(request),
    )
    return {"changed": True}


@router.put("/me/notifications", response_model=PatientProfileOut)
def update_notification_preferences(
    request: Request,
    payload: PatientNotificationPreferencesIn,
    patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    patient.email_reminders_enabled = payload.email_reminders_enabled
    patient.in_app_notifications_enabled = payload.in_app_notifications_enabled
    patient.marketing_updates_enabled = payload.marketing_updates_enabled
    db.commit()
    db.refresh(patient)
    _log_patient_action(
        db,
        patient.id,
        "NOTIFICATION_PREFS_UPDATED",
        "patient",
        patient.id,
        "Updated notification preferences",
        _client_ip(request),
    )
    return _to_profile_out(patient)


# ---------------- DASHBOARD ENDPOINT ----------------


@router.get("/dashboard", response_model=PatientDashboardOut)
def get_dashboard(
    patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    all_appts = _get_patient_appointments_enriched(db, patient.id)
    today_ist = datetime.now(IST).date()

    upcoming = [
        a
        for a in all_appts
        if a.status in ("confirmed", "pending")
        and datetime.strptime(a.appointment_date, "%Y-%m-%d").date() >= today_ist
    ]
    upcoming.sort(key=lambda a: (a.appointment_date, a.appointment_time))
    completed = [a for a in all_appts if a.status == "completed"]
    cancelled = [a for a in all_appts if a.status == "cancelled"]

    recent_activity = sorted(all_appts, key=lambda a: a.created_at, reverse=True)[:5]

    unread_count = (
        db.query(PatientNotification)
        .filter(
            PatientNotification.patient_id == patient.id,
            PatientNotification.is_read == False,  # noqa: E712
        )
        .count()
    )
    recent_notifs = (
        db.query(PatientNotification)
        .filter(PatientNotification.patient_id == patient.id)
        .order_by(PatientNotification.created_at.desc())
        .limit(5)
        .all()
    )

    return PatientDashboardOut(
        patient=_to_profile_out(patient),
        stats=PatientDashboardStats(
            upcoming=len(upcoming),
            total=len(all_appts),
            completed=len(completed),
            cancelled=len(cancelled),
        ),
        upcoming_appointments=upcoming[:4],
        recent_activity=recent_activity,
        unread_notifications_count=unread_count,
        recent_notifications=[_to_notif_out(n) for n in recent_notifs],
    )


# ---------------- APPOINTMENTS ENDPOINTS (IDOR-PROTECTED) ----------------


@router.get("/appointments", response_model=list[PatientAppointmentOut])
def list_patient_appointments(
    bucket: str = Query(default="all", pattern=r"^(all|upcoming|past|cancelled)$"),
    search: str = Query(default="", max_length=100),
    status_filter: str = Query(default="all", alias="status"),
    department_id: str = Query(default="all"),
    patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    items = _get_patient_appointments_enriched(db, patient.id)
    today_ist = datetime.now(IST).date()

    if bucket == "upcoming":
        items = [
            a
            for a in items
            if a.status in ("confirmed", "pending")
            and datetime.strptime(a.appointment_date, "%Y-%m-%d").date() >= today_ist
        ]
        items.sort(key=lambda a: (a.appointment_date, a.appointment_time))
    elif bucket == "past":
        items = [
            a
            for a in items
            if a.status == "completed"
            or (
                a.status in ("confirmed", "pending")
                and datetime.strptime(a.appointment_date, "%Y-%m-%d").date() < today_ist
            )
        ]
    elif bucket == "cancelled":
        items = [a for a in items if a.status == "cancelled"]

    if status_filter and status_filter != "all":
        items = [a for a in items if a.status == status_filter]
    if department_id and department_id != "all":
        items = [a for a in items if a.department_id == department_id]
    if search.strip():
        q = search.strip().lower()
        items = [
            a
            for a in items
            if q in a.id.lower()
            or q in a.doctor_name.lower()
            or q in a.department_name.lower()
            or q in a.doctor_specialty.lower()
            or q in a.appointment_date.lower()
        ]

    return items


@router.post("/appointments", response_model=PatientAppointmentOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("20/minute")
def book_patient_appointment(
    request: Request,
    payload: PatientBookAppointmentIn,
    patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    if not payload.consent_given:
        raise HTTPException(status_code=400, detail="Privacy consent is required")

    doctor = db.query(Doctor).filter(Doctor.id == payload.doctor_id).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")
    department = db.query(Department).filter(Department.id == payload.department_id).first()
    if not department or doctor.department_id != department.id:
        raise HTTPException(status_code=400, detail="Doctor does not belong to selected department")

    _check_slot_available(db, doctor, payload.appointment_date, payload.appointment_time)

    # Prevent duplicate booking by same patient for same doctor & date
    duplicate = (
        db.query(Appointment)
        .filter(
            Appointment.doctor_id == doctor.id,
            Appointment.appointment_date == payload.appointment_date,
            Appointment.status != "cancelled",
            (
                (Appointment.patient_id == patient.id)
                | (Appointment.email == patient.email)
                | (Appointment.phone == patient.phone)
            ),
        )
        .first()
    )
    if duplicate:
        raise HTTPException(
            status_code=409,
            detail="You already have an active appointment with this doctor on this date.",
        )

    appt = Appointment(
        id=_generate_appointment_id(payload.appointment_date),
        patient_id=patient.id,
        patient_name=patient.full_name,
        phone=patient.phone,
        email=patient.email,
        doctor_id=doctor.id,
        department_id=department.id,
        appointment_date=payload.appointment_date,
        appointment_time=payload.appointment_time,
        booking_source="portal",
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

    safe_send_appointment_email(db, appt, "confirmation")
    _create_notification(
        db,
        patient.id,
        "booking",
        f"Appointment Confirmed ({appt.id})",
        f"Your visit with {doctor.name} ({department.name}) is confirmed for {appt.appointment_date} at {appt.appointment_time} (IST).",
        appointment_id=appt.id,
    )
    _log_patient_action(
        db,
        patient.id,
        "APPOINTMENT_BOOKED",
        "appointment",
        appt.id,
        f"Booked {doctor.id} on {appt.appointment_date} {appt.appointment_time}",
        _client_ip(request),
    )
    return _to_patient_appt_out(appt, doctor, department)


@router.get("/appointments/{appointment_id}", response_model=PatientAppointmentOut)
def get_patient_appointment(
    appointment_id: str,
    patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    appt = (
        db.query(Appointment)
        .filter(Appointment.id == appointment_id, Appointment.patient_id == patient.id)
        .first()
    )
    if not appt:
        raise HTTPException(status_code=404, detail="Appointment not found")
    doctor = db.query(Doctor).filter(Doctor.id == appt.doctor_id).first()
    dept = db.query(Department).filter(Department.id == appt.department_id).first()
    return _to_patient_appt_out(appt, doctor, dept)


@router.post("/appointments/{appointment_id}/cancel", response_model=PatientAppointmentOut)
def cancel_patient_appointment(
    request: Request,
    appointment_id: str,
    patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    appt = (
        db.query(Appointment)
        .filter(Appointment.id == appointment_id, Appointment.patient_id == patient.id)
        .first()
    )
    if not appt:
        raise HTTPException(status_code=404, detail="Appointment not found")
    if appt.status == "cancelled":
        raise HTTPException(status_code=400, detail="Appointment is already cancelled")
    if appt.status == "completed":
        raise HTTPException(status_code=400, detail="Completed appointments cannot be cancelled")

    appt.status = "cancelled"
    db.commit()
    db.refresh(appt)

    doctor = db.query(Doctor).filter(Doctor.id == appt.doctor_id).first()
    dept = db.query(Department).filter(Department.id == appt.department_id).first()
    safe_send_appointment_email(db, appt, "cancellation")
    _create_notification(
        db,
        patient.id,
        "cancellation",
        f"Appointment Cancelled ({appt.id})",
        f"Your appointment with {doctor.name if doctor else 'your doctor'} on {appt.appointment_date} at {appt.appointment_time} has been cancelled.",
        appointment_id=appt.id,
    )
    _log_patient_action(
        db,
        patient.id,
        "APPOINTMENT_CANCELLED",
        "appointment",
        appt.id,
        "Patient cancelled appointment",
        _client_ip(request),
    )
    return _to_patient_appt_out(appt, doctor, dept)


@router.post("/appointments/{appointment_id}/reschedule", response_model=PatientAppointmentOut)
def reschedule_patient_appointment(
    request: Request,
    appointment_id: str,
    payload: PatientRescheduleIn,
    patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    appt = (
        db.query(Appointment)
        .filter(Appointment.id == appointment_id, Appointment.patient_id == patient.id)
        .first()
    )
    if not appt:
        raise HTTPException(status_code=404, detail="Appointment not found")
    if appt.status not in ("confirmed", "pending"):
        raise HTTPException(
            status_code=400,
            detail="Only upcoming confirmed or pending appointments can be rescheduled.",
        )

    old_date, old_time = appt.appointment_date, appt.appointment_time
    if old_date == payload.appointment_date and old_time == payload.appointment_time:
        raise HTTPException(
            status_code=400,
            detail="Please choose a different date or time slot to reschedule.",
        )

    doctor = db.query(Doctor).filter(Doctor.id == appt.doctor_id).first()
    if not doctor:
        raise HTTPException(status_code=404, detail="Doctor not found")
    dept = db.query(Department).filter(Department.id == appt.department_id).first()

    _check_slot_available(
        db,
        doctor,
        payload.appointment_date,
        payload.appointment_time,
        exclude_appointment_id=appt.id,
    )

    appt.appointment_date = payload.appointment_date
    appt.appointment_time = payload.appointment_time
    appt.status = "confirmed"

    try:
        db.commit()
        db.refresh(appt)
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="The selected slot was just booked by another patient. Please pick another time.",
        )

    safe_send_appointment_email(db, appt, "reschedule")
    _create_notification(
        db,
        patient.id,
        "reschedule",
        f"Appointment Rescheduled ({appt.id})",
        f"Moved from {old_date} {old_time} to {appt.appointment_date} at {appt.appointment_time} (IST) with {doctor.name}.",
        appointment_id=appt.id,
    )
    _log_patient_action(
        db,
        patient.id,
        "APPOINTMENT_RESCHEDULED",
        "appointment",
        appt.id,
        f"From {old_date} {old_time} to {appt.appointment_date} {appt.appointment_time}",
        _client_ip(request),
    )
    return _to_patient_appt_out(appt, doctor, dept)


# ---------------- NOTIFICATIONS ENDPOINTS ----------------


@router.get("/notifications", response_model=PatientNotificationsListOut)
def list_notifications(
    unread_only: bool = Query(default=False),
    patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    q = db.query(PatientNotification).filter(PatientNotification.patient_id == patient.id)
    unread_count = q.filter(PatientNotification.is_read == False).count()  # noqa: E712
    if unread_only:
        q = q.filter(PatientNotification.is_read == False)  # noqa: E712
    rows = q.order_by(PatientNotification.created_at.desc()).limit(100).all()
    return PatientNotificationsListOut(
        unread_count=unread_count,
        items=[_to_notif_out(n) for n in rows],
    )


@router.post("/notifications/{notification_id}/read", response_model=PatientNotificationOut)
def mark_notification_read(
    notification_id: int,
    patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    notif = (
        db.query(PatientNotification)
        .filter(
            PatientNotification.id == notification_id,
            PatientNotification.patient_id == patient.id,
        )
        .first()
    )
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")
    notif.is_read = True
    db.commit()
    db.refresh(notif)
    return _to_notif_out(notif)


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    patient: Patient = Depends(get_current_patient),
    db: Session = Depends(get_db),
):
    updated = (
        db.query(PatientNotification)
        .filter(
            PatientNotification.patient_id == patient.id,
            PatientNotification.is_read == False,  # noqa: E712
        )
        .update({"is_read": True})
    )
    db.commit()
    return {"marked_read": updated}
