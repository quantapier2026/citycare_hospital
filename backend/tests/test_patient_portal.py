from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from zoneinfo import ZoneInfo
import pytest
from fastapi.testclient import TestClient
from app.core.database import Base, SessionLocal, engine
from app.core.security import limiter
from app.main import app
from app.models.patient import EmailVerificationOTP, Patient
from app.seed import seed_database


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    limiter.reset()
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


client = TestClient(app)


def _future_date(days: int = 2) -> str:
    return (datetime.now(ZoneInfo("Asia/Kolkata")).date() + timedelta(days=days)).isoformat()


def _register_and_verify_patient(
    email: str,
    phone: str,
    name: str = "Test Patient",
    password: str = "StrongPass1",
):
    captured_otps: list[str] = []

    def _fake_send(to_email: str, first_name: str, otp: str):
        captured_otps.append(otp)
        return True, "msg_test_123", None

    with patch("app.routers.patient.send_otp_email_via_resend", side_effect=_fake_send):
        reg = client.post(
            "/api/patient/register",
            json={
                "full_name": name,
                "email": email,
                "phone": phone,
                "date_of_birth": "1995-04-12",
                "gender": "Female",
                "password": password,
                "confirm_password": password,
            },
        )
    assert reg.status_code == 201
    assert reg.json()["email_verified"] is False
    assert reg.json()["email_sent"] is True
    assert "access_token" not in reg.json()
    assert len(captured_otps) == 1
    otp = captured_otps[0]
    assert len(otp) == 6 and otp.isdigit()
    # OTP must never appear in API response
    assert otp not in reg.text

    verify = client.post(
        "/api/patient/verify-email-otp",
        json={"email": email, "otp": otp},
    )
    assert verify.status_code == 200
    return verify


def test_otp_registration_security_attempts_expiry_and_resend():
    captured_otps: list[str] = []

    def _fake_send(to_email: str, first_name: str, otp: str):
        captured_otps.append(otp)
        return True, f"msg_{len(captured_otps)}", None

    # 1. Register creates pending/unverified account and sends OTP
    with patch("app.routers.patient.send_otp_email_via_resend", side_effect=_fake_send):
        reg = client.post(
            "/api/patient/register",
            json={
                "full_name": "Meera Nair",
                "email": "meera.otp@example.com",
                "phone": "+91 9876543991",
                "password": "StrongPass1",
                "confirm_password": "StrongPass1",
            },
        )
    assert reg.status_code == 201
    data = reg.json()
    assert data["email_verified"] is False
    assert data["email_sent"] is True
    assert data["resend_cooldown_seconds"] == 60
    first_otp = captured_otps[0]
    assert first_otp not in reg.text

    # 2. Verify OTP is hashed in database (never stored in plain text)
    db = SessionLocal()
    try:
        otp_row = db.query(EmailVerificationOTP).filter(
            EmailVerificationOTP.email == "meera.otp@example.com"
        ).first()
        assert otp_row is not None
        assert otp_row.otp_hash != first_otp
        assert first_otp not in otp_row.otp_hash
    finally:
        db.close()

    # 3. Unverified patient cannot log in or access dashboard
    login_blocked = client.post(
        "/api/patient/auth/login",
        json={"identifier": "meera.otp@example.com", "password": "StrongPass1"},
    )
    assert login_blocked.status_code == 403
    assert "EMAIL_NOT_VERIFIED:" in login_blocked.json()["detail"]

    dash_blocked = client.get("/api/patient/dashboard")
    assert dash_blocked.status_code == 401

    # 4. Verification status endpoint does not leak PII or OTP
    status_res = client.get(
        "/api/patient/verification-status",
        params={"email": "meera.otp@example.com"},
    )
    assert status_res.status_code == 200
    assert status_res.json()["exists"] is True
    assert status_res.json()["email_verified"] is False
    assert status_res.json()["cooldown_seconds"] > 0
    assert "Meera" not in status_res.text

    # 5. Resend cooldown enforced within 60 seconds
    resend_blocked = client.post(
        "/api/patient/send-email-otp",
        json={"email": "meera.otp@example.com"},
    )
    assert resend_blocked.status_code == 429

    # 6. Incorrect OTP increments attempts and rejects
    wrong_otp = "000000" if first_otp != "000000" else "999999"
    bad_verify = client.post(
        "/api/patient/verify-email-otp",
        json={"email": "meera.otp@example.com", "otp": wrong_otp},
    )
    assert bad_verify.status_code == 400
    assert "4 attempts remaining" in bad_verify.json()["detail"]

    # 7. Simulate expired OTP -> rejected
    db = SessionLocal()
    try:
        otp_row = db.query(EmailVerificationOTP).filter(
            EmailVerificationOTP.email == "meera.otp@example.com",
            EmailVerificationOTP.invalidated == False,  # noqa: E712
        ).first()
        otp_row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        # Move created_at back so we can also test resend after cooldown
        otp_row.created_at = datetime.now(timezone.utc) - timedelta(seconds=65)
        db.commit()
    finally:
        db.close()

    expired_verify = client.post(
        "/api/patient/verify-email-otp",
        json={"email": "meera.otp@example.com", "otp": first_otp},
    )
    assert expired_verify.status_code == 400
    assert "expired" in expired_verify.json()["detail"].lower()

    # 8. Resend after cooldown issues a new OTP and invalidates old ones
    with patch("app.routers.patient.send_otp_email_via_resend", side_effect=_fake_send):
        resend_ok = client.post(
            "/api/patient/send-email-otp",
            json={"email": "meera.otp@example.com"},
        )
    assert resend_ok.status_code == 200
    assert resend_ok.json()["email_sent"] is True
    second_otp = captured_otps[1]

    # 9. Correct OTP activates account and returns session token
    verify_ok = client.post(
        "/api/patient/verify-email-otp",
        json={"email": "meera.otp@example.com", "otp": second_otp},
    )
    assert verify_ok.status_code == 200
    token = verify_ok.json()["access_token"]
    assert verify_ok.json()["patient"]["email_verified"] is True

    dash_ok = client.get(
        "/api/patient/dashboard",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert dash_ok.status_code == 200


def test_otp_max_attempts_invalidates_code():
    captured_otps: list[str] = []

    def _fake_send(to_email: str, first_name: str, otp: str):
        captured_otps.append(otp)
        return True, "msg_attempts", None

    with patch("app.routers.patient.send_otp_email_via_resend", side_effect=_fake_send):
        reg = client.post(
            "/api/patient/register",
            json={
                "full_name": "Attempt User",
                "email": "attempts@example.com",
                "phone": "9876543992",
                "password": "StrongPass1",
                "confirm_password": "StrongPass1",
            },
        )
    assert reg.status_code == 201
    real_otp = captured_otps[0]
    wrong_otp = "111111" if real_otp != "111111" else "222222"

    for i in range(4):
        res = client.post(
            "/api/patient/verify-email-otp",
            json={"email": "attempts@example.com", "otp": wrong_otp},
        )
        assert res.status_code == 400

    fifth = client.post(
        "/api/patient/verify-email-otp",
        json={"email": "attempts@example.com", "otp": wrong_otp},
    )
    assert fifth.status_code == 429

    # Even the real OTP is now rejected because it was invalidated
    after_lock = client.post(
        "/api/patient/verify-email-otp",
        json={"email": "attempts@example.com", "otp": real_otp},
    )
    assert after_lock.status_code == 400


def test_missing_resend_config_reports_failure_honestly():
    # Without RESEND_API_KEY configured, register MUST NOT claim email was sent
    with patch("app.services.resend_service.is_resend_configured", return_value=False):
        reg = client.post(
            "/api/patient/register",
            json={
                "full_name": "No Key User",
                "email": "nokey@example.com",
                "phone": "9876543993",
                "password": "StrongPass1",
                "confirm_password": "StrongPass1",
            },
        )
    assert reg.status_code == 201
    assert reg.json()["email_sent"] is False
    assert reg.json()["email_verified"] is False
    assert "RESEND_API_KEY" in (reg.json()["error"] or "")


def test_patient_register_login_logout_and_role_isolation():
    # Registration with mismatched passwords fails
    bad = client.post(
        "/api/patient/register",
        json={
            "full_name": "Bad User",
            "email": "bad@example.com",
            "phone": "9999988881",
            "date_of_birth": "1995-04-12",
            "password": "StrongPass1",
            "confirm_password": "DifferentPass1",
        },
    )
    assert bad.status_code == 422

    # Valid registration + OTP verification
    reg = _register_and_verify_patient("alice@example.com", "+91 9876543211", "Alice Verma")
    token = reg.json()["access_token"]
    assert "hashed_password" not in reg.json()["patient"]

    # Duplicate email rejected
    dup = client.post(
        "/api/patient/register",
        json={
            "full_name": "Alice Two",
            "email": "alice@example.com",
            "phone": "+91 9876543212",
            "date_of_birth": "1995-04-12",
            "password": "StrongPass1",
            "confirm_password": "StrongPass1",
        },
    )
    assert dup.status_code == 409

    # Login with mobile number works
    login_phone = client.post(
        "/api/patient/auth/login",
        json={"identifier": "9876543211", "password": "StrongPass1"},
    )
    assert login_phone.status_code == 200
    phone_token = login_phone.json()["access_token"]

    # Wrong password rejected
    wrong_pw = client.post(
        "/api/patient/auth/login",
        json={"identifier": "alice@example.com", "password": "WrongPassword1"},
    )
    assert wrong_pw.status_code == 401

    # Patient token must NOT access admin endpoints
    admin_attempt = client.get(
        "/api/admin/stats",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert admin_attempt.status_code == 403

    # Logout revokes session
    logout_res = client.post(
        "/api/patient/auth/logout",
        headers={"Authorization": f"Bearer {phone_token}"},
    )
    assert logout_res.status_code == 200
    after_logout = client.get(
        "/api/patient/me",
        headers={"Authorization": f"Bearer {phone_token}"},
    )
    assert after_logout.status_code == 401


def test_forgot_and_reset_password_invalidates_sessions():
    reg = _register_and_verify_patient("resetme@example.com", "9876543220", "Reset User", "OldPass123")
    old_token = reg.json()["access_token"]

    forgot = client.post("/api/patient/auth/forgot-password", json={"email": "resetme@example.com"})
    assert forgot.status_code == 200
    reset_token = forgot.json()["dev_reset_token"]
    assert reset_token

    reset = client.post(
        "/api/patient/auth/reset-password",
        json={
            "token": reset_token,
            "new_password": "NewPass456",
            "confirm_password": "NewPass456",
        },
    )
    assert reset.status_code == 200

    # Old session is invalidated
    old_me = client.get("/api/patient/me", headers={"Authorization": f"Bearer {old_token}"})
    assert old_me.status_code == 401

    # Old password fails, new password works
    fail_login = client.post(
        "/api/patient/auth/login",
        json={"identifier": "resetme@example.com", "password": "OldPass123"},
    )
    assert fail_login.status_code == 401
    ok_login = client.post(
        "/api/patient/auth/login",
        json={"identifier": "resetme@example.com", "password": "NewPass456"},
    )
    assert ok_login.status_code == 200


def test_appointment_lifecycle_reschedule_and_idor_protection():
    reg_a = _register_and_verify_patient("patient.a@example.com", "9876543231", "Patient A")
    reg_b = _register_and_verify_patient("patient.b@example.com", "9876543232", "Patient B")
    token_a = reg_a.json()["access_token"]
    token_b = reg_b.json()["access_token"]
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    date_1 = _future_date(2)
    date_2 = _future_date(4)

    book_a = client.post(
        "/api/patient/appointments",
        headers=headers_a,
        json={
            "doctor_id": "doc-arjun-mehta",
            "department_id": "dept-cardiology",
            "appointment_date": date_1,
            "appointment_time": "09:30 AM",
            "consent_given": True,
        },
    )
    assert book_a.status_code == 201
    appt_a_id = book_a.json()["id"]

    # Patient B cannot book the exact same slot (double booking prevention)
    conflict_b = client.post(
        "/api/patient/appointments",
        headers=headers_b,
        json={
            "doctor_id": "doc-arjun-mehta",
            "department_id": "dept-cardiology",
            "appointment_date": date_1,
            "appointment_time": "09:30 AM",
            "consent_given": True,
        },
    )
    assert conflict_b.status_code == 409

    # Patient B books another slot on date_2
    book_b = client.post(
        "/api/patient/appointments",
        headers=headers_b,
        json={
            "doctor_id": "doc-arjun-mehta",
            "department_id": "dept-cardiology",
            "appointment_date": date_2,
            "appointment_time": "10:30 AM",
            "consent_given": True,
        },
    )
    assert book_b.status_code == 201

    # IDOR tests
    assert client.get(f"/api/patient/appointments/{appt_a_id}", headers=headers_b).status_code == 404
    assert client.post(f"/api/patient/appointments/{appt_a_id}/cancel", headers=headers_b).status_code == 404
    assert (
        client.post(
            f"/api/patient/appointments/{appt_a_id}/reschedule",
            headers=headers_b,
            json={"appointment_date": date_2, "appointment_time": "11:30 AM"},
        ).status_code
        == 404
    )

    # Clash reschedule fails
    clash_resched = client.post(
        f"/api/patient/appointments/{appt_a_id}/reschedule",
        headers=headers_a,
        json={"appointment_date": date_2, "appointment_time": "10:30 AM"},
    )
    assert clash_resched.status_code == 409

    # Valid reschedule succeeds
    ok_resched = client.post(
        f"/api/patient/appointments/{appt_a_id}/reschedule",
        headers=headers_a,
        json={"appointment_date": date_2, "appointment_time": "11:30 AM"},
    )
    assert ok_resched.status_code == 200
    assert ok_resched.json()["appointment_date"] == date_2
    assert ok_resched.json()["appointment_time"] == "11:30 AM"

    # Dashboard stats
    dash_a = client.get("/api/patient/dashboard", headers=headers_a)
    assert dash_a.status_code == 200
    assert dash_a.json()["stats"]["upcoming"] == 1
    assert dash_a.json()["stats"]["total"] == 1
    assert dash_a.json()["unread_notifications_count"] >= 2

    # Notification IDOR protection
    notifs_a = client.get("/api/patient/notifications", headers=headers_a).json()["items"]
    notif_id_a = notifs_a[0]["id"]
    assert (
        client.post(f"/api/patient/notifications/{notif_id_a}/read", headers=headers_b).status_code
        == 404
    )

    # Cancel appointment
    cancel_a = client.post(f"/api/patient/appointments/{appt_a_id}/cancel", headers=headers_a)
    assert cancel_a.status_code == 200
    assert cancel_a.json()["status"] == "cancelled"

    dash_after = client.get("/api/patient/dashboard", headers=headers_a).json()
    assert dash_after["stats"]["cancelled"] == 1
    assert dash_after["stats"]["upcoming"] == 0


def test_profile_update_requires_password_for_sensitive_fields():
    reg = _register_and_verify_patient("profile@example.com", "9876543244", "Profile User", "SecurePass1")
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    ok_name = client.put(
        "/api/patient/me",
        headers=headers,
        json={
            "full_name": "Profile Updated",
            "email": "profile@example.com",
            "phone": "9876543244",
            "date_of_birth": "1995-04-12",
            "gender": "Female",
        },
    )
    assert ok_name.status_code == 200
    assert ok_name.json()["full_name"] == "Profile Updated"

    no_pw = client.put(
        "/api/patient/me",
        headers=headers,
        json={
            "full_name": "Profile Updated",
            "email": "newemail@example.com",
            "phone": "9876543244",
            "date_of_birth": "1995-04-12",
            "gender": "Female",
        },
    )
    assert no_pw.status_code == 403

    with_pw = client.put(
        "/api/patient/me",
        headers=headers,
        json={
            "full_name": "Profile Updated",
            "email": "newemail@example.com",
            "phone": "9876543244",
            "date_of_birth": "1995-04-12",
            "gender": "Female",
            "current_password": "SecurePass1",
        },
    )
    assert with_pw.status_code == 200
    assert with_pw.json()["email"] == "newemail@example.com"
