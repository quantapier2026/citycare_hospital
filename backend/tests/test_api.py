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
    doc_list = docs.json()
    assert len(doc_list) == 40
    assert len({d["id"] for d in doc_list}) == 40
    assert len({d["profile_image"] for d in doc_list}) == 40

    # At least 5 doctors in every department
    for dept in depts.json():
        dept_docs = [d for d in doc_list if d["department_id"] == dept["id"]]
        assert len(dept_docs) >= 5, f"Expected >=5 doctors in {dept['name']}"

    doc = client.get("/api/doctors/doc-arjun-mehta")
    assert doc.status_code == 200
    assert doc.json()["name"] == "Dr. Arjun Mehta"
    assert len(doc.json()["languages"]) >= 1
    assert doc.json()["consultation_room"]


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

    # 1. Ask for cardiologist -> returns all 5 cardiologists
    r1 = client.post("/api/chat", json={"session_id": sid, "message": "I need a cardiologist"})
    assert r1.status_code == 200
    assert r1.json()["mode"] == "demo"
    assert r1.json()["ui_type"] == "doctors"
    assert len(r1.json()["ui_data"]) == 5
    assert any(d["name"] == "Dr. Arjun Mehta" for d in r1.json()["ui_data"])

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

    # 7. Cancel via chat with verification (now requires explicit confirmation step)
    r6 = client.post(
        "/api/chat",
        json={"session_id": sid, "message": f"Cancel {appt_id} 9876512345"},
    )
    assert r6.status_code == 200
    assert r6.json()["ui_type"] == "cancel_summary"

    r7 = client.post(
        "/api/chat",
        json={"session_id": sid, "message": "Confirm"},
    )
    assert r7.status_code == 200
    assert "cancelled" in r7.json()["reply"].lower()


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


def test_doctor_directory_search_filter_sort_and_ai_search():
    # Search by name
    r_name = client.get("/api/doctors", params={"search": "Arjun"})
    assert r_name.status_code == 200
    assert len(r_name.json()) == 1
    assert r_name.json()[0]["id"] == "doc-arjun-mehta"

    # Search by specialization
    r_spec = client.get("/api/doctors", params={"search": "Neurologist"})
    assert r_spec.status_code == 200
    assert len(r_spec.json()) >= 1
    assert any(d["name"] == "Dr. Kavita Rao" for d in r_spec.json())

    # Exact specialty filter
    r_specialty = client.get("/api/doctors", params={"specialty": "Epilepsy"})
    assert r_specialty.status_code == 200
    assert any(d["name"] == "Dr. Shreya Banerjee" for d in r_specialty.json())

    # Filter by department
    r_dept = client.get("/api/doctors", params={"department_id": "dept-cardiology"})
    assert r_dept.status_code == 200
    assert len(r_dept.json()) == 5
    assert all(d["department_id"] == "dept-cardiology" for d in r_dept.json())

    # Combined filters: min_experience + max_fee + day + available_only
    r_combo = client.get(
        "/api/doctors",
        params={
            "min_experience": 12,
            "max_fee": 850,
            "day": "Mon",
            "available_only": True,
        },
    )
    assert r_combo.status_code == 200
    for doc in r_combo.json():
        assert doc["experience_years"] >= 12
        assert doc["consultation_fee"] <= 850
        assert "Mon" in doc["available_days"]
        assert doc["is_available"] is True

    # Sorting: experience_desc
    r_exp_desc = client.get("/api/doctors", params={"sort_by": "experience_desc"})
    assert r_exp_desc.status_code == 200
    exps = [d["experience_years"] for d in r_exp_desc.json()]
    assert exps == sorted(exps, reverse=True)

    # Sorting: fee_asc
    r_fee_asc = client.get("/api/doctors", params={"sort_by": "fee_asc"})
    assert r_fee_asc.status_code == 200
    fees = [d["consultation_fee"] for d in r_fee_asc.json()]
    assert fees == sorted(fees)

    # AI Receptionist returns consultation fees & profile URLs
    r_ai_fee = client.post(
        "/api/chat",
        json={"session_id": "dir-test-1", "message": "What are the consultation fees?"},
    )
    assert r_ai_fee.status_code == 200
    assert r_ai_fee.json()["ui_type"] == "doctors"
    assert r_ai_fee.json()["ui_data"][0]["profile_url"].startswith("/doctors/")

    # AI Receptionist search by specialization keyword
    r_ai_spec = client.post(
        "/api/chat",
        json={"session_id": "dir-test-2", "message": "Find a neurologist"},
    )
    assert r_ai_spec.status_code == 200
    assert r_ai_spec.json()["ui_type"] == "doctors"
    assert any(d["name"] == "Dr. Kavita Rao" for d in r_ai_spec.json()["ui_data"])


def test_admin_doctor_crud_lifecycle():
    token = client.post(
        "/api/admin/login",
        json={"username": "admin", "password": "CityCareAdmin@2026"},
    ).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Create
    create_res = client.post(
        "/api/admin/doctors",
        headers=headers,
        json={
            "name": "Dr. Kabir Malhotra",
            "department_id": "dept-cardiology",
            "specialty": "Preventive Heart Specialist",
            "qualification": "MBBS, MD, DM (Demo)",
            "experience_years": 10,
            "consultation_fee": 800,
            "profile_image": "https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=600&q=80",
            "bio": "Demo specialist profile created by admin test.",
            "languages": ["English", "Hindi"],
            "consultation_room": "Heart Wing, Room 212",
            "is_available": True,
            "available_days": ["Mon", "Wed", "Fri"],
            "available_slots": ["10:00 AM", "11:00 AM"],
        },
    )
    assert create_res.status_code == 201
    new_id = create_res.json()["id"]

    # Update fee & room
    upd_res = client.put(
        f"/api/admin/doctors/{new_id}",
        headers=headers,
        json={
            "name": "Dr. Kabir Malhotra",
            "department_id": "dept-cardiology",
            "specialty": "Preventive Heart Specialist",
            "qualification": "MBBS, MD, DM (Demo)",
            "experience_years": 11,
            "consultation_fee": 950,
            "profile_image": "https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=600&q=80",
            "bio": "Updated demo bio.",
            "languages": ["English", "Hindi", "Kannada"],
            "consultation_room": "Heart Wing, Room 215",
            "is_available": True,
            "available_days": ["Mon", "Wed", "Fri"],
            "available_slots": ["10:00 AM", "11:00 AM", "04:00 PM"],
        },
    )
    assert upd_res.status_code == 200

    fetched = client.get(f"/api/doctors/{new_id}").json()
    assert fetched["consultation_fee"] == 950
    assert fetched["consultation_room"] == "Heart Wing, Room 215"
    assert "Kannada" in fetched["languages"]

    # Delete doctor (no appointments -> deleted)
    del_res = client.delete(f"/api/admin/doctors/{new_id}", headers=headers)
    assert del_res.status_code == 200
    assert del_res.json()["action"] == "deleted"
    assert client.get(f"/api/doctors/{new_id}").status_code == 404



