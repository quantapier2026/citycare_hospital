from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
import pytest
from fastapi.testclient import TestClient
from app.core.database import Base, SessionLocal, engine
from app.core.security import limiter
from app.main import app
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


def _register_patient(email: str, phone: str, name: str = "Test Patient", password: str = "StrongPass1"):
    res = client.post(
        "/api/patient/auth/register",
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
    return res


def test_patient_register_login_logout_and_role_isolation():
    # Registration with mismatched passwords fails
    bad = client.post(
        "/api/patient/auth/register",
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

    # Valid registration
    reg = _register_patient("alice@example.com", "+91 9876543211", "Alice Verma")
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    assert "hashed_password" not in reg.json()["patient"]

    # Duplicate email rejected
    dup = _register_patient("alice@example.com", "+91 9876543212", "Alice Two")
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
    reg = _register_patient("resetme@example.com", "9876543220", "Reset User", "OldPass123")
    assert reg.status_code == 201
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
    reg_a = _register_patient("patient.a@example.com", "9876543231", "Patient A")
    reg_b = _register_patient("patient.b@example.com", "9876543232", "Patient B")
    token_a = reg_a.json()["access_token"]
    token_b = reg_b.json()["access_token"]
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    date_1 = _future_date(2)
    date_2 = _future_date(4)

    # Patient A books an appointment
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

    # IDOR tests: Patient B CANNOT view, reschedule, or cancel Patient A's appointment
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

    # Patient A cannot reschedule onto Patient B's booked slot
    clash_resched = client.post(
        f"/api/patient/appointments/{appt_a_id}/reschedule",
        headers=headers_a,
        json={"appointment_date": date_2, "appointment_time": "10:30 AM"},
    )
    assert clash_resched.status_code == 409

    # Patient A successfully reschedules to an open slot
    ok_resched = client.post(
        f"/api/patient/appointments/{appt_a_id}/reschedule",
        headers=headers_a,
        json={"appointment_date": date_2, "appointment_time": "11:30 AM"},
    )
    assert ok_resched.status_code == 200
    assert ok_resched.json()["appointment_date"] == date_2
    assert ok_resched.json()["appointment_time"] == "11:30 AM"

    # Dashboard reflects upcoming appointment and unread notifications
    dash_a = client.get("/api/patient/dashboard", headers=headers_a)
    assert dash_a.status_code == 200
    assert dash_a.json()["stats"]["upcoming"] == 1
    assert dash_a.json()["stats"]["total"] == 1
    assert dash_a.json()["unread_notifications_count"] >= 2

    # Patient B cannot mark Patient A's notification as read
    notifs_a = client.get("/api/patient/notifications", headers=headers_a).json()["items"]
    notif_id_a = notifs_a[0]["id"]
    assert (
        client.post(f"/api/patient/notifications/{notif_id_a}/read", headers=headers_b).status_code
        == 404
    )

    # Patient A cancels appointment
    cancel_a = client.post(f"/api/patient/appointments/{appt_a_id}/cancel", headers=headers_a)
    assert cancel_a.status_code == 200
    assert cancel_a.json()["status"] == "cancelled"

    dash_after = client.get("/api/patient/dashboard", headers=headers_a).json()
    assert dash_after["stats"]["cancelled"] == 1
    assert dash_after["stats"]["upcoming"] == 0


def test_profile_update_requires_password_for_sensitive_fields():
    reg = _register_patient("profile@example.com", "9876543244", "Profile User", "SecurePass1")
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Non-sensitive update succeeds without password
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

    # Changing email without current password fails with 403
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

    # Changing email with correct current password succeeds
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
