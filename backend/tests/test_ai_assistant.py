from datetime import datetime, timedelta
from unittest.mock import patch
from zoneinfo import ZoneInfo
import json
import pytest
from fastapi.testclient import TestClient

from app.core.database import SessionLocal
from app.main import app
from app.models.appointment import Appointment
from app.models.blocked_slot import DoctorBlockedSlot
from app.models.doctor import Doctor
from app.models.patient import Patient, PatientAuditLog
from app.services.ai_receptionist import (
    _SESSIONS,
    tool_cancel_appointment,
    tool_create_appointment,
    tool_get_doctor_availability,
    tool_get_patient_appointments,
    tool_recommend_doctors,
    tool_reschedule_appointment,
)

IST = ZoneInfo("Asia/Kolkata")
client = TestClient(app)


def _future_working_date(doctor: Doctor, start_offset: int = 2) -> str:
    days = [d.lower()[:3] for d in json.loads(doctor.available_days_json or "[]")]
    base = datetime.now(IST).date()
    for offset in range(start_offset, 21):
        cand = base + timedelta(days=offset)
        if not days or cand.strftime("%a").lower()[:3] in days:
            return cand.isoformat()
    return (base + timedelta(days=start_offset)).isoformat()


def _create_verified_patient_token(email: str, phone: str, password: str = "TestPass@2026") -> tuple[str, str]:
    db = SessionLocal()
    try:
        existing = db.query(Patient).filter(Patient.email == email).first()
        if existing:
            db.delete(existing)
            db.commit()
    finally:
        db.close()

    reg = client.post(
        "/api/patient/auth/register",
        json={
            "full_name": "AI Test Patient",
            "email": email,
            "phone": phone,
            "password": password,
            "confirm_password": password,
        },
    )
    assert reg.status_code in (200, 201), reg.text
    reg_body = reg.json()
    patient_id = (reg_body.get("patient") or reg_body).get("id")
    if not patient_id:
        db_lookup = SessionLocal()
        try:
            patient_id = db_lookup.query(Patient).filter(Patient.email == email).first().id
        finally:
            db_lookup.close()

    db = SessionLocal()
    try:
        pat = db.query(Patient).filter(Patient.id == patient_id).first()
        pat.email_verified = True
        db.commit()
    finally:
        db.close()

    login = client.post(
        "/api/patient/auth/login",
        json={"identifier": email, "password": password},
    )
    assert login.status_code == 200, login.text
    return login.json()["access_token"], patient_id


def _cleanup_records(appt_ids: list[str], patient_ids: list[str]) -> None:
    db = SessionLocal()
    try:
        for aid in appt_ids:
            db.query(Appointment).filter(Appointment.id == aid).delete()
            db.query(PatientAuditLog).filter(PatientAuditLog.target_id == aid).delete()
        for pid in patient_ids:
            db.query(Patient).filter(Patient.id == pid).delete()
        db.commit()
    finally:
        db.close()


def test_ai_doctor_recommendation_and_availability_endpoint():
    db = SessionLocal()
    try:
        recs = tool_recommend_doctors(db, department="Cardiology", limit=3)
        assert len(recs) > 0
        assert all(r["department_name"] == "Cardiology" for r in recs)
        doc = db.query(Doctor).filter(Doctor.id == recs[0]["id"]).first()
        date_str = _future_working_date(doc, 2)
    finally:
        db.close()

    res = client.get(f"/api/doctors/{recs[0]['id']}/availability?date={date_str}")
    assert res.status_code == 200
    body = res.json()
    assert body["doctor_id"] == recs[0]["id"]
    assert isinstance(body["available_slots"], list)


def test_ai_booking_reschedule_cancel_and_idor_flow():
    _SESSIONS.clear()
    token1, p1_id = _create_verified_patient_token("ai.pat1@citycare.test", "9100011122")
    token2, p2_id = _create_verified_patient_token("ai.pat2@citycare.test", "9100033344")
    created_appts: list[str] = []

    try:
        db = SessionLocal()
        doc = db.query(Doctor).filter(Doctor.is_available == True).first()  # noqa: E712
        slots = json.loads(doc.available_slots_json)
        date1 = _future_working_date(doc, 3)
        date2 = _future_working_date(doc, 5)
        slot1 = slots[0]
        slot2 = slots[1] if len(slots) > 1 else slots[0]

        # 1. Book appointment via AI tool
        pat1 = db.query(Patient).filter(Patient.id == p1_id).first()
        pat2 = db.query(Patient).filter(Patient.id == p2_id).first()
        booked = tool_create_appointment(
            db, pat1.full_name, pat1.phone, pat1.email, doc.id, date1, slot1, current_patient=pat1
        )
        assert "error" not in booked, booked
        appt_id = booked["id"]
        created_appts.append(appt_id)

        # 4. Already-booked slot rejected
        dup_slot = tool_create_appointment(
            db, pat2.full_name, pat2.phone, pat2.email, doc.id, date1, slot1, current_patient=pat2
        )
        assert "error" in dup_slot

        # 8. IDOR: pat2 cannot reschedule or cancel pat1's appointment
        idor_resched = tool_reschedule_appointment(db, appt_id, date2, slot2, current_patient=pat2)
        assert "error" in idor_resched
        idor_cancel = tool_cancel_appointment(db, appt_id, current_patient=pat2)
        assert "error" in idor_cancel

        # 7. pat1 successfully reschedules
        resched = tool_reschedule_appointment(db, appt_id, date2, slot2, current_patient=pat1)
        assert "error" not in resched, resched
        assert resched["appointment_date"] == date2
        assert resched["appointment_time"] == slot2

        # 6. pat1 successfully cancels (soft-cancel, slot released)
        cancelled = tool_cancel_appointment(db, appt_id, current_patient=pat1)
        assert cancelled.get("status") == "cancelled"
        still_exists = db.query(Appointment).filter(Appointment.id == appt_id).first()
        assert still_exists is not None and still_exists.status == "cancelled"

        # 9. Unauthenticated visitor blocked from private appointments
        unauth = tool_get_patient_appointments(db, None)
        assert unauth.get("auth_required") is True
        db.close()

        # Also verify chat endpoint requires login for "My appointments"
        anon_client = TestClient(app)
        chat_unauth = anon_client.post(
            "/api/chat",
            json={"session_id": "test-unauth-1", "message": "Show my appointments"},
        )
        assert chat_unauth.status_code == 200
        assert chat_unauth.json()["ui_type"] == "auth_required"

        # Authenticated chat sees appointments
        chat_auth = anon_client.post(
            "/api/chat",
            headers={"Authorization": f"Bearer {token1}"},
            json={"session_id": "test-auth-1", "message": "Show my appointments"},
        )
        assert chat_auth.status_code == 200
        assert chat_auth.json()["ui_type"] == "my_appointments"
    finally:
        _cleanup_records(created_appts, [p1_id, p2_id])


def test_ai_unavailable_doctor_and_blocked_date():
    db = SessionLocal()
    block_id = None
    doc_id = None
    orig_avail = True
    try:
        doc = db.query(Doctor).first()
        doc_id = doc.id
        orig_avail = doc.is_available
        future_date = _future_working_date(doc, 4)
        past_date = (datetime.now(IST).date() - timedelta(days=1)).isoformat()

        # Past date rejected
        past_res = tool_get_doctor_availability(db, doc.id, past_date)
        assert "error" in past_res

        # Full-day leave block respected
        block = DoctorBlockedSlot(doctor_id=doc.id, blocked_date=future_date, blocked_time=None, reason="Test leave")
        db.add(block)
        db.commit()
        block_id = block.id
        blocked_res = tool_get_doctor_availability(db, doc.id, future_date)
        assert blocked_res["is_on_leave"] is True
        assert blocked_res["available_slots"] == []

        # Unavailable doctor respected
        doc.is_available = False
        db.commit()
        unavail_res = tool_get_doctor_availability(db, doc.id, future_date)
        assert unavail_res["available_slots"] == []
    finally:
        if block_id:
            db.query(DoctorBlockedSlot).filter(DoctorBlockedSlot.id == block_id).delete()
        if doc_id:
            d = db.query(Doctor).filter(Doctor.id == doc_id).first()
            if d:
                d.is_available = orig_avail
        db.commit()
        db.close()


def test_ai_incomplete_request_asks_followup():
    _SESSIONS.clear()
    res = client.post(
        "/api/chat",
        json={"session_id": "test-followup-1", "message": "I want to book an appointment"},
    )
    assert res.status_code == 200
    reply = res.json()["reply"].lower()
    assert "department" in reply or "doctor" in reply
    assert "date" in reply


def test_ai_booking_survives_notification_failure():
    created_appts: list[str] = []
    db = SessionLocal()
    try:
        doc = db.query(Doctor).filter(Doctor.is_available == True).first()  # noqa: E712
        date_str = _future_working_date(doc, 7)
        slot = json.loads(doc.available_slots_json)[0]

        with patch("app.services.email_service.send_appointment_email", side_effect=RuntimeError("SMTP down")):
            res = tool_create_appointment(
                db, "Resilience Test", "9876500011", "resilience@citycare.test", doc.id, date_str, slot
            )
        assert "error" not in res, res
        assert res["status"] == "confirmed"
        assert res["email_notification_sent"] is False
        created_appts.append(res["id"])
    finally:
        db.close()
        _cleanup_records(created_appts, [])
