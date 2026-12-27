import hashlib
import hmac
import html
import logging
import secrets
import httpx
from app.core.config import settings

logger = logging.getLogger(__name__)

RESEND_API_URL = "https://api.resend.com/emails"
OTP_EXPIRY_MINUTES = 5
OTP_MAX_ATTEMPTS = 5
OTP_RESEND_COOLDOWN_SECONDS = 60


# Checks whether RESEND_API_KEY and a verified EMAIL_FROM address are configured
# (rejecting empty or placeholder values so OTP delivery never silently fakes success).
def is_resend_configured() -> bool:
    key = (settings.RESEND_API_KEY or "").strip()
    sender = (settings.EMAIL_FROM or "").strip()
    if not key or not sender:
        return False
    if key in ("re_your_actual_api_key", "replace-me", "your_resend_api_key"):
        return False
    if "your-verified-sender-domain@example.com" in sender:
        return False
    return True


def generate_otp() -> str:
    """Generate a cryptographically secure 6-digit numeric OTP."""
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_otp(otp: str, patient_id: str, email: str) -> str:
    """Compute an HMAC-SHA256 hash bound to the patient, email, and server secret."""
    message = f"{patient_id}:{email.strip().lower()}:{otp.strip()}".encode("utf-8")
    secret = settings.SECRET_KEY.encode("utf-8")
    return hmac.new(secret, message, hashlib.sha256).hexdigest()


# Constant-time HMAC-SHA256 verification comparing a user-submitted OTP against the stored hash.
def verify_otp_hash(otp: str, patient_id: str, email: str, expected_hash: str) -> bool:
    candidate = hash_otp(otp, patient_id, email)
    return hmac.compare_digest(candidate, expected_hash)


# Renders the branded CityCare Hospital HTML email template for 6-digit OTP verification,
# escaping the recipient's name to prevent HTML injection.
def build_otp_email_html(first_name: str, otp: str) -> str:
    safe_name = html.escape(first_name.strip() or "Patient")
    spaced_otp = " ".join(list(otp))
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Verify Your Email Address — CityCare Hospital</title>
</head>
<body style="margin:0;padding:0;background-color:#F7FAFC;font-family:'Inter',Arial,Helvetica,sans-serif;color:#172B3A;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F7FAFC;padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0;box-shadow:0 8px 24px rgba(16,45,70,0.06);">
          <!-- Header -->
          <tr>
            <td style="background-color:#102D46;padding:28px 32px;text-align:left;">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="width:38px;height:38px;background-color:#1769AA;border-radius:8px;text-align:center;vertical-align:middle;color:#FFFFFF;font-size:22px;font-weight:700;line-height:38px;">+</td>
                  <td style="padding-left:12px;">
                    <div style="font-family:Georgia,serif;font-size:20px;font-weight:600;color:#FFFFFF;line-height:1.1;">CityCare</div>
                    <div style="font-size:10px;font-weight:600;letter-spacing:2.2px;text-transform:uppercase;color:#93C5FD;margin-top:2px;">Hospital</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding:36px 32px 28px;">
              <h1 style="margin:0 0 12px;font-family:Georgia,serif;font-size:26px;font-weight:600;color:#102D46;line-height:1.25;">
                Verify Your Email Address
              </h1>
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#334155;">
                Dear <strong>{safe_name}</strong>,
              </p>
              <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#334155;">
                Thank you for registering with the <strong>CityCare Hospital Patient Portal</strong>. Please use the 6-digit verification code below to verify your email address and activate your account:
              </p>

              <!-- OTP Box -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;">
                <tr>
                  <td align="center" style="background-color:#EAF4FA;border:2px dashed #1769AA;border-radius:12px;padding:24px 16px;">
                    <div style="font-size:11px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase;color:#1769AA;margin-bottom:8px;">
                      Your Verification Code
                    </div>
                    <div style="font-family:'Courier New',Courier,monospace;font-size:36px;font-weight:700;letter-spacing:6px;color:#102D46;">
                      {spaced_otp}
                    </div>
                  </td>
                </tr>
              </table>

              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;text-align:center;">
                This verification code will expire in <strong>{OTP_EXPIRY_MINUTES} minutes</strong>.
              </p>

              <!-- Security Notice -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;margin:20px 0 8px;">
                <tr>
                  <td style="padding:14px 16px;font-size:13px;line-height:1.5;color:#92400E;">
                    <strong>Security Notice:</strong> Never share this OTP with anyone, including hospital staff. CityCare Hospital will never ask for your verification code over phone or chat. If you did not request this code, you can safely ignore this email.
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background-color:#F7FAFC;border-top:1px solid #E2E8F0;padding:20px 32px;text-align:center;font-size:12px;line-height:1.5;color:#64748B;">
              <strong style="color:#102D46;">CityCare Hospital</strong> • Patient Portal Verification<br />
              42 Healthcare Boulevard, Bengaluru • 24/7 Helpline: +91 80 4567 8900
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def send_otp_email_via_resend(
    to_email: str,
    first_name: str,
    otp: str,
) -> tuple[bool, str | None, str | None]:
    """Send a 6-digit OTP email through the official Resend REST API.

    Returns (success, resend_message_id, error_message).
    Never logs or returns the OTP value.
    """
    if not is_resend_configured():
        return (
            False,
            None,
            "Email delivery service is not configured. Please set RESEND_API_KEY and EMAIL_FROM in the backend environment.",
        )

    payload = {
        "from": settings.EMAIL_FROM.strip(),
        "to": [to_email.strip().lower()],
        "subject": "Verify Your Email Address — CityCare Hospital",
        "html": build_otp_email_html(first_name, otp),
    }
    headers = {
        "Authorization": f"Bearer {settings.RESEND_API_KEY.strip()}",
        "Content-Type": "application/json",
    }

    try:
        with httpx.Client(timeout=15.0) as client:
            response = client.post(RESEND_API_URL, json=payload, headers=headers)
    except httpx.TimeoutException:
        logger.warning("Resend API request timed out while sending verification email")
        return False, None, "Email delivery timed out. Please try resending the verification code."
    except httpx.RequestError as exc:
        logger.warning("Resend API network error: %s", type(exc).__name__)
        return False, None, "Network error while contacting email service. Please try again."

    if response.status_code in (200, 201):
        try:
            body = response.json()
            message_id = body.get("id")
        except ValueError:
            message_id = None
        if message_id:
            return True, str(message_id), None
        return False, None, "Email provider did not confirm message acceptance."

    # Extract safe error message from Resend response
    detail = f"Resend API rejected the request (HTTP {response.status_code})."
    try:
        err_body = response.json()
        msg = err_body.get("message") or err_body.get("error")
        if isinstance(msg, str) and msg.strip():
            detail = f"Email delivery failed: {msg.strip()[:200]}"
    except ValueError:
        pass
    logger.warning("Resend API returned HTTP %s", response.status_code)
    return False, None, detail
