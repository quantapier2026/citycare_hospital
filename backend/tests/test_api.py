from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
import pytest
from fastapi.testclient import TestClient
from app.core.database import Base, SessionLocal, engine
from app.main import app
from app.seed import seed_database


@pytest.fixture(autouse=True)
def reset_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


client = TestClient(app)


def _tomorrow_ist() -> str:
    return (datetime.now(ZoneInfo("Asia/Kolkata")).date() + timedelta(days=1)).isoformat()


def test_departments_and_doctors_seeded():
    depts = client.get("/api/departments")
    assert depts.status_code == 200
    assert len(depts.json()) == 8

    docs = client.get("/api/doctors")
    assert docs.status_code == 200
    assert len(docs.json()) == 8

    doc = client.get("/api/doctors/doc-arjun-mehta")
    assert doc.status_code == 200
    assert doc.json()["name"] == "Dr. Arjun Mehta"


def test_successful_booking_and_cancellation():
    date_str = _tomorrow_ist()
    slots_res = client.get(
        "/api/appointments/available-slots",
        params={"doctor_id": "doc-arjun-mehta", "appointment_date": date_str},
    )
    assert slots_res.status_code == 200
    assert "09:30 AM" in slots_res.json()["available_slots"]

    book_res = client.post(
        "/api/appointments",
        json={
            "patient_name": "Aarav Sharma",
            "phone": "+91 9876543210",
            "email": "aarav@example.com",
            "doctor_id": "doc-arjun-mehta",
            "department_id": "dept-cardiology",
            "appointment_date": date_str,
            "appointment_time": "09:30 AM",
            "consent_given": True,
        },
    )
    assert book_res.status_code == 201
    appt_id = book_res.json()["id"]
    assert appt_id.startswith("CC-")

    # Slot should no longer be available
    slots_after = client.get(
        "/api/appointments/available-slots",
        params={"doctor_id": "doc-arjun-mehta", "appointment_date": date_str},
    )
    assert "09:30 AM" not in slots_after.json()["available_slots"]

    # Cancel appointment with wrong verification -> 403
    bad_cancel = client.post(
        f"/api/appointments/{appt_id}/cancel",
        json={"verification": "wrong@example.com"},
    )
    assert bad_cancel.status_code == 403

    # Cancel appointment with matching phone -> 200
    cancel_res = client.post(
        f"/api/appointments/{appt_id}/cancel",
        json={"verification": "9876543210"},
    )
    assert cancel_res.status_code == 200
    assert cancel_res.json()["status"] == "cancelled"

    # Slot should be available again
    slots_reopened = client.get(
        "/api/appointments/available-slots",
        params={"doctor_id": "doc-arjun-mehta", "appointment_date": date_str},
    )
    assert "09:30 AM" in slots_reopened.json()["available_slots"]


def test_invalid_patient_details():
    res = client.post(
        "/api/appointments",
        json={
            "patient_name": "A",
            "phone": "123",
            "email": "not-an-email",
            "doctor_id": "doc-arjun-mehta",
            "department_id": "dept-cardiology",
            "appointment_date": _tomorrow_ist(),
            "appointment_time": "09:30 AM",
            "consent_given": True,
        },
    )
    assert res.status_code == 422


def test_unavailable_slot():
    res = client.post(
        "/api/appointments",
        json={
            "patient_name": "Priya Nair",
            "phone": "9876500001",
            "email": "priya@example.com",
            "doctor_id": "doc-arjun-mehta",
            "department_id": "dept-cardiology",
            "appointment_date": _tomorrow_ist(),
            "appointment_time": "11:59 PM",
            "consent_given": True,
        },
    )
    assert res.status_code == 400


def test_duplicate_booking_prevented():
    date_str = _tomorrow_ist()
    payload = {
        "patient_name": "Rohan Verma",
        "phone": "9876500002",
        "email": "rohan@example.com",
        "doctor_id": "doc-arjun-mehta",
        "department_id": "dept-cardiology",
        "appointment_date": date_str,
        "appointment_time": "09:30 AM",
        "consent_given": True,
    }
    res1 = client.post("/api/appointments", json=payload)
    assert res1.status_code == 201

    payload["appointment_time"] = "10:30 AM"
    res2 = client.post("/api/appointments", json=payload)
    assert res2.status_code == 409


def test_simultaneous_booking_prevented():
    date_str = _tomorrow_ist()

    def book(idx: int):
        return client.post(
            "/api/appointments",
            json={
                "patient_name": f"Patient {idx}",
                "phone": f"987650001{idx}",
                "email": f"patient{idx}@example.com",
                "doctor_id": "doc-arjun-mehta",
                "department_id": "dept-cardiology",
                "appointment_date": date_str,
                "appointment_time": "11:30 AM",
                "consent_given": True,
            },
        ).status_code

    with ThreadPoolExecutor(max_workers=4) as pool:
        statuses = list(pool.map(book, range(4)))

    assert statuses.count(201) == 1
    assert statuses.count(409) == 3


def test_admin_authentication():
    # Unauthenticated request fails
    unauth = client.get("/api/admin/appointments")
    assert unauth.status_code == 401

    # Wrong password fails
    bad_login = client.post(
        "/api/admin/login",
        json={"username": "admin", "password": "wrong-password"},
    )
    assert bad_login.status_code == 401

    # Valid login succeeds
    good_login = client.post(
        "/api/admin/login",
        json={"username": "admin", "password": "CityCareAdmin@2026"},
    )
    assert good_login.status_code == 200
    token = good_login.json()["access_token"]

    auth_res = client.get(
        "/api/admin/appointments",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert auth_res.status_code == 200


def test_ai_chatbot_full_booking_and_cancellation():
    sid = "test-chat-session-1"

    # 1. Ask for cardiologist
    r1 = client.post("/api/chat", json={"session_id": sid, "message": "I need a cardiologist"})
    assert r1.status_code == 200
    assert r1.json()["mode"] == "demo"
    assert r1.json()["ui_type"] == "doctors"
    assert r1.json()["ui_data"][0]["name"] == "Dr. Arjun Mehta"

    # 2. Select doctor -> get real available slots
    r2 = client.post("/api/chat", json={"session_id": sid, "message": "Check slots for Dr. Arjun Mehta"})
    assert r2.status_code == 200
    assert r2.json()["ui_type"] == "slots"
    assert "09:30 AM" in r2.json()["ui_data"]["available_slots"]

    # 3. Select slot
    r3 = client.post("/api/chat", json={"session_id": sid, "message": "09:30 AM"})
    assert r3.status_code == 200

    # 4. Enter patient details -> get summary
    r4 = client.post(
        "/api/chat",
        json={"session_id": sid, "message": "Neha Kapoor, 9876512345, neha@example.com"},
    )
    assert r4.status_code == 200
    assert r4.json()["ui_type"] == "summary"

    # 5. Confirm -> saved in SQLite
    r5 = client.post("/api/chat", json={"session_id": sid, "message": "Confirm"})
    assert r5.status_code == 200
    assert r5.json()["ui_type"] == "confirmation"
    appt_id = r5.json()["ui_data"]["id"]
    assert appt_id.startswith("CC-")

    # 6. Verify in database via GET /api/appointments/{id}
    db_res = client.get(f"/api/appointments/{appt_id}")
    assert db_res.status_code == 200
    assert db_res.json()["patient_name"] == "Neha Kapoor"

    # 7. Cancel via chat with verification
    r6 = client.post(
        "/api/chat",
        json={"session_id": sid, "message": f"Cancel {appt_id} 9876512345"},
    )
    assert r6.status_code == 200
    assert "cancelled" in r6.json()["reply"].lower()


def test_email_notifications_and_reminders():
    # Login as admin
    token = client.post(
        "/api/admin/login",
        json={"username": "admin", "password": "CityCareAdmin@2026"},
    ).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Book an appointment for tomorrow
    date_str = _tomorrow_ist()
    book_res = client.post(
        "/api/appointments",
        json={
            "patient_name": "Kavya Menon",
            "phone": "9876501111",
            "email": "kavya@example.com",
            "doctor_id": "doc-arjun-mehta",
            "department_id": "dept-cardiology",
            "appointment_date": date_str,
            "appointment_time": "09:30 AM",
            "consent_given": True,
        },
    )
    assert book_res.status_code == 201
    appt_id = book_res.json()["id"]

    # Confirmation email should be recorded
    notifs = client.get("/api/admin/notifications", headers=headers).json()
    assert any(n["appointment_id"] == appt_id and n["notification_type"] == "confirmation" for n in notifs)

    # Trigger reminders (within 24h)
    rem1 = client.post("/api/admin/notifications/run-reminders", headers=headers)
    assert rem1.status_code == 200

    # Running reminders again should not duplicate
    rem2 = client.post("/api/admin/notifications/run-reminders", headers=headers)
    assert rem2.status_code == 200
    assert rem2.json()["sent"] == 0

    # Cancel appointment -> cancellation email recorded
    client.post(
        f"/api/appointments/{appt_id}/cancel",
        json={"verification": "kavya@example.com"},
    )
    notifs_after = client.get("/api/admin/notifications", headers=headers).json()
    assert any(n["appointment_id"] == appt_id and n["notification_type"] == "cancellation" for n in notifs_after)


def test_admin_status_csv_slot_blocking_and_logout():
    token = client.post(
        "/api/admin/login",
        json={"username": "admin", "password": "CityCareAdmin@2026"},
    ).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    date_str = _tomorrow_ist()
    appt_id = client.post(
        "/api/appointments",
        json={
            "patient_name": "Vikram Rao",
            "phone": "9876502222",
            "email": "vikram@example.com",
            "doctor_id": "doc-arjun-mehta",
            "department_id": "dept-cardiology",
            "appointment_date": date_str,
            "appointment_time": "10:30 AM",
            "consent_given": True,
        },
    ).json()["id"]

    # 1. Admin status update
    st_res = client.patch(
        f"/api/admin/appointments/{appt_id}/status",
        headers=headers,
        json={"status": "completed"},
    )
    assert st_res.status_code == 200
    assert st_res.json()["status"] == "completed"

    # 2. CSV export
    csv_res = client.get("/api/admin/appointments/export", headers=headers)
    assert csv_res.status_code == 200
    assert "Appointment ID" in csv_res.text
    assert appt_id in csv_res.text

    # 3. Block slot 11:30 AM -> unavailable in available-slots
    blk_res = client.post(
        "/api/admin/doctors/doc-arjun-mehta/block",
        headers=headers,
        json={"blocked_date": date_str, "blocked_time": "11:30 AM", "reason": "Surgery"},
    )
    assert blk_res.status_code == 201
    slots_res = client.get(
        "/api/appointments/available-slots",
        params={"doctor_id": "doc-arjun-mehta", "appointment_date": date_str},
    ).json()
    assert "11:30 AM" not in slots_res["available_slots"]

    # 4. Admin logout revokes JWT
    out_res = client.post("/api/admin/logout", headers=headers)
    assert out_res.status_code == 200
    after_logout = client.get("/api/admin/appointments", headers=headers)
    assert after_logout.status_code == 401


