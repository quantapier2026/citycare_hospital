from datetime import datetime, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
import smtplib
from zoneinfo import ZoneInfo
from sqlalchemy.orm import Session
from app.core.config import settings
from app.models.appointment import Appointment
from app.models.department import Department
from app.models.doctor import Doctor
from app.models.notification import EmailNotification, NotificationSettings

IST = ZoneInfo("Asia/Kolkata")
MAX_RETRIES = 3


# Retrieves the singleton NotificationSettings row (id=1), creating it with defaults if missing.
def get_or_create_settings(db: Session) -> NotificationSettings:
    cfg = db.query(NotificationSettings).filter(NotificationSettings.id == 1).first()
    if not cfg:
        cfg = NotificationSettings(id=1)
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


# Renders a branded HTML appointment notification email (confirmation, cancellation, or reminder).
def _render_html(
    title: str,
    badge: str,
    patient_name: str,
    appt: Appointment,
    doctor_name: str,
    specialty: str,
    dept_name: str,
    body_note: str,
) -> str:
    return f"""<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#f8fafc;font-family:Arial,sans-serif;color:#1e293b;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:580px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:#0A2540;padding:24px;color:#ffffff;">
              <div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#7dd3fc;">CityCare Hospital</div>
              <h1 style="margin:6px 0 0;font-size:20px;">{title}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:#e0f2fe;color:#0369a1;font-size:11px;font-weight:bold;">{badge}</span>
              <p style="font-size:14px;margin:16px 0;">Dear <strong>{patient_name}</strong>,</p>
              <p style="font-size:14px;line-height:1.5;color:#475569;">{body_note}</p>
              <table width="100%" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin:18px 0;font-size:13px;">
                <tr><td style="padding:4px 0;"><strong>Appointment ID:</strong> {appt.id}</td></tr>
                <tr><td style="padding:4px 0;"><strong>Doctor:</strong> {doctor_name} ({specialty})</td></tr>
                <tr><td style="padding:4px 0;"><strong>Department:</strong> {dept_name}</td></tr>
                <tr><td style="padding:4px 0;"><strong>Date &amp; Time:</strong> {appt.appointment_date} at {appt.appointment_time} (IST)</td></tr>
              </table>
              <p style="font-size:12px;color:#64748b;line-height:1.5;">
                To check or cancel your appointment, use our AI Receptionist on the website with your Appointment ID (<strong>{appt.id}</strong>) and registered phone/email.<br/>
                <strong>CityCare Hospital</strong> • 42 Healthcare Boulevard, Bengaluru • +91 80 4567 8900
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


# Sends an email via SMTP when EMAIL_MODE='smtp', or records 'sent_dev_preview' in dev mode.
def _deliver_smtp(recipient: str, subject: str, html_body: str) -> tuple[str, str]:
    if settings.EMAIL_MODE != "smtp" or not settings.SMTP_HOST or not settings.SMTP_USER:
        return "sent_dev_preview", ""
    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = settings.EMAIL_FROM
        msg["To"] = recipient
        msg.attach(MIMEText(html_body, "html"))
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
            server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.sendmail(settings.EMAIL_FROM, [recipient], msg.as_string())
        return "sent", ""
    except Exception as exc:
        return "failed", str(exc)[:250]


# Builds, sends (or previews), and logs an appointment email notification to `email_notifications`
# if the corresponding notification type is enabled in NotificationSettings.
def send_appointment_email(db: Session, appt: Appointment, notification_type: str) -> EmailNotification | None:
    cfg = get_or_create_settings(db)
    if notification_type in ("confirmation", "reschedule") and not cfg.confirmations_enabled:
        return None
    if notification_type == "cancellation" and not cfg.cancellations_enabled:
        return None
    if notification_type.startswith("reminder_") and not cfg.reminders_enabled:
        return None

    # Respect patient notification preference for reminder emails
    if notification_type.startswith("reminder_") and appt.patient_id:
        from app.models.patient import Patient

        pat = db.query(Patient).filter(Patient.id == appt.patient_id).first()
        if pat and not pat.email_reminders_enabled:
            return None

    doc = db.query(Doctor).filter(Doctor.id == appt.doctor_id).first()
    dept = db.query(Department).filter(Department.id == appt.department_id).first()
    doc_name = doc.name if doc else "Specialist"
    specialty = doc.specialty if doc else ""
    dept_name = dept.name if dept else ""

    if notification_type == "confirmation":
        subject = f"Appointment Confirmed: {appt.id} — CityCare Hospital"
        html = _render_html(
            "Appointment Confirmed",
            "CONFIRMED",
            appt.patient_name,
            appt,
            doc_name,
            specialty,
            dept_name,
            "Your appointment at CityCare Hospital has been successfully scheduled.",
        )
    elif notification_type == "reschedule":
        subject = f"Appointment Rescheduled: {appt.id} — CityCare Hospital"
        html = _render_html(
            "Appointment Rescheduled",
            "RESCHEDULED",
            appt.patient_name,
            appt,
            doc_name,
            specialty,
            dept_name,
            "Your appointment at CityCare Hospital has been successfully moved to the new date and time shown below.",
        )
    elif notification_type == "cancellation":
        subject = f"Appointment Cancelled: {appt.id} — CityCare Hospital"
        html = _render_html(
            "Appointment Cancelled",
            "CANCELLED",
            appt.patient_name,
            appt,
            doc_name,
            specialty,
            dept_name,
            "This email confirms that your appointment has been cancelled. You may book a new slot anytime.",
        )
    else:
        hrs = "24 hours" if notification_type == "reminder_24h" else "2 hours"
        subject = f"Appointment Reminder ({hrs}): {appt.id} — CityCare Hospital"
        html = _render_html(
            f"Upcoming Appointment Reminder ({hrs})",
            "REMINDER",
            appt.patient_name,
            appt,
            doc_name,
            specialty,
            dept_name,
            f"This is a friendly reminder that your appointment is in approximately {hrs}.",
        )

    status_val, err = _deliver_smtp(appt.email, subject, html)
    record = EmailNotification(
        appointment_id=appt.id,
        recipient_email=appt.email,
        notification_type=notification_type,
        subject=subject,
        html_body=html,
        status=status_val,
        retry_count=0 if status_val != "failed" else 1,
        error_message=err,
        sent_at=datetime.now(timezone.utc) if status_val != "failed" else None,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def safe_send_appointment_email(
    db: Session, appt: Appointment, notification_type: str
) -> tuple[bool, str | None]:
    """Attempts to send an appointment email without failing the caller's committed transaction."""
    try:
        record = send_appointment_email(db, appt, notification_type)
        if record is None:
            return False, "skipped_by_settings"
        if record.status == "failed":
            return False, record.error_message or "delivery_failed"
        return True, None
    except Exception as exc:
        try:
            db.rollback()
        except Exception:
            pass
        return False, str(exc)[:200]


def run_due_reminders(db: Session) -> dict[str, int]:
    cfg = get_or_create_settings(db)
    if not cfg.reminders_enabled:
        return {"sent": 0, "skipped": 0}

    now_ist = datetime.now(IST)
    confirmed = db.query(Appointment).filter(Appointment.status == "confirmed").all()
    sent_count = 0

    for appt in confirmed:
        try:
            appt_dt = datetime.strptime(
                f"{appt.appointment_date} {appt.appointment_time}", "%Y-%m-%d %I:%M %p"
            ).replace(tzinfo=IST)
        except ValueError:
            continue

        hours_until = (appt_dt - now_ist).total_seconds() / 3600.0
        if hours_until <= 0:
            continue

        for r_type, target_h in [
            ("reminder_24h", cfg.reminder_hours_primary),
            ("reminder_2h", cfg.reminder_hours_secondary),
        ]:
            if 0 < hours_until <= target_h:
                exists = (
                    db.query(EmailNotification)
                    .filter(
                        EmailNotification.appointment_id == appt.id,
                        EmailNotification.notification_type == r_type,
                        EmailNotification.status != "failed",
                    )
                    .first()
                )
                if not exists:
                    res = send_appointment_email(db, appt, r_type)
                    if res and res.status != "failed":
                        sent_count += 1

    return {"sent": sent_count}


def retry_failed_notification(db: Session, notification_id: int) -> EmailNotification | None:
    rec = db.query(EmailNotification).filter(EmailNotification.id == notification_id).first()
    if not rec:
        return None
    if rec.retry_count >= MAX_RETRIES:
        return rec
    status_val, err = _deliver_smtp(rec.recipient_email, rec.subject, rec.html_body)
    rec.retry_count += 1
    rec.status = status_val
    rec.error_message = err
    if status_val != "failed":
        rec.sent_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(rec)
    return rec
