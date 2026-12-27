from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
import pytest
from fastapi.testclient import TestClient
from app.core.config import settings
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


def _login_admin(username: str | None = None, password: str | None = None) -> dict:
    res = client.post(
        "/api/admin/login",
        json={
            "username": username or settings.ADMIN_DEFAULT_USERNAME,
            "password": password or settings.ADMIN_DEFAULT_PASSWORD,
        },
    )
    assert res.status_code == 200
    data = res.json()
    return {"headers": {"Authorization": f"Bearer {data['access_token']}"}, "data": data}


def _future_date(days: int = 3) -> str:
    return (datetime.now(ZoneInfo("Asia/Kolkata")).date() + timedelta(days=days)).isoformat()


def test_hms_stats_patients_search_and_financial_setup_state():
    auth = _login_admin()
    headers = auth["headers"]
    assert auth["data"]["role"] == "super_admin"

    stats = client.get("/api/admin/stats", headers=headers, params={"range": "all"})
    assert stats.status_code == 200
    s = stats.json()
    assert s["total_doctors"] == 40
    assert s["total_departments"] == 8
    assert s["total_patients"] >= 1
    assert s["has_payment_records"] is False
    assert s["monthly_revenue"] is None

    # Patient management list + profile (must NOT leak hashed_password or OTP)
    pts = client.get("/api/admin/patients", headers=headers)
    assert pts.status_code == 200
    assert pts.json()["total"] >= 1
    pid = pts.json()["items"][0]["id"]
    assert "hashed_password" not in pts.text

    detail = client.get(f"/api/admin/patients/{pid}", headers=headers)
    assert detail.status_code == 200
    assert "hashed_password" not in detail.text

    # Global search
    search = client.get("/api/admin/search", headers=headers, params={"q": "Arjun"})
    assert search.status_code == 200
    assert len(search.json()["doctors"]) >= 1

    # Honest financial setup state
    fin = client.get("/api/admin/financials/summary", headers=headers)
    assert fin.status_code == 200
    assert fin.json()["has_records"] is False
    assert fin.json()["payments_configured"] is False


def test_staff_rbac_enforced_on_backend():
    super_headers = _login_admin()["headers"]

    # Create a receptionist staff user
    create = client.post(
        "/api/admin/staff",
        headers=super_headers,
        json={
            "username": "rec_demo",
            "full_name": "Demo Receptionist",
            "email": "rec@citycare.demo",
            "role": "receptionist",
            "password": "ReceptionPassword1",
        },
    )
    assert create.status_code == 201

    rec_headers = _login_admin("rec_demo", "ReceptionPassword1")["headers"]

    # Receptionist CAN view patients and stats
    assert client.get("/api/admin/patients", headers=rec_headers).status_code == 200
    assert client.get("/api/admin/stats", headers=rec_headers).status_code == 200

    # Receptionist CANNOT manage staff, modify settings, or deactivate patients
    assert client.get("/api/admin/staff", headers=rec_headers).status_code == 403
    assert client.put(
        "/api/admin/settings",
        headers=rec_headers,
        json={
            "hospital_name": "Hacked",
            "logo_url": "",
            "address": "Addr",
            "phone": "12345",
            "emergency_phone": "12345",
            "email": "a@b.com",
            "operating_hours": "9-5",
            "cancellation_hours_notice": 2,
            "max_bookings_per_day": 5,
        },
    ).status_code == 403
    assert client.patch(
        "/api/admin/patients/PAT-DEMO2026/status",
        headers=rec_headers,
        json={"is_active": False},
    ).status_code == 403


def test_chatbot_faqs_broadcast_reports_settings_and_reschedule():
    headers = _login_admin()["headers"]

    # Settings must NOT expose secrets
    cfg = client.get("/api/admin/settings", headers=headers)
    assert cfg.status_code == 200
    assert "RESEND_API_KEY" not in cfg.text
    assert "SECRET_KEY" not in cfg.text

    # FAQ CRUD
    faq = client.post(
        "/api/admin/chatbot/faqs",
        headers=headers,
        json={
            "question": "What are visiting hours?",
            "answer": "4:00 PM to 7:00 PM daily.",
            "category": "Visitors",
            "is_active": True,
        },
    )
    assert faq.status_code == 201
    faq_id = faq.json()["id"]
    assert client.delete(f"/api/admin/chatbot/faqs/{faq_id}", headers=headers).status_code == 200

    # Chatbot stats after real chat message
    chat_res = client.post("/api/chat", json={"session_id": "hms-test-1", "message": "Find a cardiologist"})
    assert chat_res.status_code == 200
    cb_stats = client.get("/api/admin/chatbot/stats", headers=headers)
    assert cb_stats.status_code == 200
    assert cb_stats.json()["total_messages"] >= 1

    # Broadcast announcement
    bc = client.post(
        "/api/admin/notifications/broadcast",
        headers=headers,
        json={"title": "Health Camp", "message": "Free heart checkup this Sunday."},
    )
    assert bc.status_code == 200
    assert bc.json()["sent_in_portal"] >= 1

    # Reports JSON & CSV
    rep = client.get("/api/admin/reports/departments", headers=headers)
    assert rep.status_code == 200
    assert len(rep.json()["rows"]) == 8

    rep_csv = client.get("/api/admin/reports/appointments", headers=headers, params={"export": "true"})
    assert rep_csv.status_code == 200
    assert "text/csv" in rep_csv.headers["content-type"]

    # Admin reschedule appointment
    new_date = _future_date(5)
    resched = client.post(
        "/api/admin/appointments/CC-DEMO-UP01/reschedule",
        headers=headers,
        json={"appointment_date": new_date, "appointment_time": "11:30 AM"},
    )
    assert resched.status_code == 200
    assert resched.json()["appointment_date"] == new_date
