from fastapi.testclient import TestClient
from app.main import app
from app.core.database import SessionLocal
from app.core.security import create_access_token, hash_password
from app.models.admin import AdminUser
from app.models.appointment import Appointment
from app.models.department import Department
from app.models.doctor import Doctor
from app.models.audit_log import AdminAuditLog
from app.models.hms import PaymentRecord
from app.models.patient import Patient


def _admin_headers(role: str = "super_admin", username: str = "admin") -> dict[str, str]:
    token = create_access_token(subject=username, role=role)
    return {"Authorization": f"Bearer {token}"}


def test_analytics_requires_admin_auth():
    with TestClient(app) as client:
        r = client.get("/api/admin/analytics/overview")
        assert r.status_code == 401


def test_analytics_rbac_blocks_receptionist_and_patient():
    with TestClient(app) as client:
        db = SessionLocal()
        try:
            recep = db.query(AdminUser).filter(AdminUser.username == "test_recep_analytics").first()
            if not recep:
                recep = AdminUser(
                    username="test_recep_analytics",
                    full_name="Test Receptionist",
                    email="recep.analytics@citycare.demo",
                    role="receptionist",
                    hashed_password=hash_password("RecepPass@123"),
                    is_active=True,
                )
                db.add(recep)
                db.commit()
        finally:
            db.close()

        r_recep = client.get(
            "/api/admin/analytics/overview",
            headers=_admin_headers(role="receptionist", username="test_recep_analytics"),
        )
        assert r_recep.status_code == 403

        r_patient = client.get(
            "/api/admin/analytics/overview",
            headers=_admin_headers(role="patient", username="pat-123"),
        )
        assert r_patient.status_code == 403


def test_analytics_overview_matches_db_counts():
    with TestClient(app) as client:
        db = SessionLocal()
        try:
            expected_patients = db.query(Patient).count()
            expected_doctors = db.query(Doctor).count()
            expected_depts = db.query(Department).count()
            expected_appts = db.query(Appointment).count()
        finally:
            db.close()

        r = client.get("/api/admin/analytics/overview?range=all", headers=_admin_headers())
        assert r.status_code == 200
        data = r.json()
        assert data["timezone"] == "Asia/Kolkata"
        kpi_map = {k["key"]: k for k in data["kpis"]}
        assert kpi_map["total_patients"]["value"] == expected_patients
        assert kpi_map["total_doctors"]["value"] == expected_doctors
        assert kpi_map["total_departments"]["value"] == expected_depts
        assert kpi_map["total_appointments"]["value"] == expected_appts
        # All-time range has no previous baseline -> never misleading %
        assert kpi_map["total_appointments"]["change_pct"] is None


def test_appointments_patients_departments_doctors_insights():
    with TestClient(app) as client:
        headers = _admin_headers()

        r_appt = client.get(
            "/api/admin/analytics/appointments?range=30d&compare_from=2025-01-01&compare_to=2025-01-31",
            headers=headers,
        )
        assert r_appt.status_code == 200
        appt_data = r_appt.json()
        assert "daily" in appt_data and "weekly" in appt_data and "monthly" in appt_data
        assert "peak_days" in appt_data and len(appt_data["peak_days"]) == 7
        assert appt_data["comparison"] is not None

        r_pat = client.get("/api/admin/analytics/patients?range=30d", headers=headers)
        assert r_pat.status_code == 200
        pat_data = r_pat.json()
        assert pat_data["mobile_verification_supported"] is False
        assert "privacy_note" in pat_data

        r_dept = client.get("/api/admin/analytics/departments?range=all", headers=headers)
        assert r_dept.status_code == 200
        assert len(r_dept.json()["departments"]) >= 8

        r_doc = client.get("/api/admin/analytics/doctors?range=all", headers=headers)
        assert r_doc.status_code == 200
        assert "clinical" in r_doc.json()["disclaimer"].lower()

        r_ins = client.get("/api/admin/analytics/insights?range=all", headers=headers)
        assert r_ins.status_code == 200
        ins_data = r_ins.json()
        assert ins_data["mode"] == "rule_based"
        assert isinstance(ins_data["insights"], list)


def test_financial_analytics_honest_when_no_payments():
    with TestClient(app) as client:
        db = SessionLocal()
        try:
            payment_count = db.query(PaymentRecord).count()
        finally:
            db.close()

        r = client.get("/api/admin/analytics/finance?range=30d", headers=_admin_headers())
        assert r.status_code == 200
        data = r.json()
        if payment_count == 0:
            assert data["configured"] is False
            assert "unavailable" in data["message"].lower()
            assert data["summary"] is None


def test_reports_exports_and_audit_logging():
    with TestClient(app) as client:
        headers = _admin_headers()

        # Invalid range validation
        r_bad = client.get(
            "/api/admin/analytics/overview?range=custom&date_from=2026-05-10&date_to=2026-05-01",
            headers=headers,
        )
        assert r_bad.status_code == 400

        # JSON preview
        r_json = client.get(
            "/api/admin/analytics/reports/department_performance?range=all&format=json",
            headers=headers,
        )
        assert r_json.status_code == 200
        assert r_json.json()["meta"]["timezone"] == "Asia/Kolkata"

        # CSV export
        r_csv = client.get(
            "/api/admin/analytics/reports/daily_appointments?range=all&format=csv",
            headers=headers,
        )
        assert r_csv.status_code == 200
        assert "text/csv" in r_csv.headers["content-type"]

        # XLSX export
        r_xlsx = client.get(
            "/api/admin/analytics/reports/doctor_performance?range=all&format=xlsx",
            headers=headers,
        )
        assert r_xlsx.status_code == 200
        assert "spreadsheetml.sheet" in r_xlsx.headers["content-type"]
        assert len(r_xlsx.content) > 1000

        # PDF export
        r_pdf = client.get(
            "/api/admin/analytics/reports/email_verification?range=all&format=pdf",
            headers=headers,
        )
        assert r_pdf.status_code == 200
        assert "application/pdf" in r_pdf.headers["content-type"]
        assert r_pdf.content.startswith(b"%PDF")

        db = SessionLocal()
        try:
            logs = (
                db.query(AdminAuditLog)
                .filter(AdminAuditLog.action == "EXPORT_REPORT")
                .order_by(AdminAuditLog.id.desc())
                .limit(5)
                .all()
            )
            assert len(logs) >= 3
        finally:
            db.close()
