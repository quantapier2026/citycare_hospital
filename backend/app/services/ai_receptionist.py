from datetime import datetime, timedelta
import json
import os
import re
import secrets
from typing import Any
from zoneinfo import ZoneInfo

try:
    from google import genai
    from google.genai import types
except ImportError:
    genai = None  # type: ignore[assignment]
    types = None  # type: ignore[assignment]
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.appointment import Appointment
from app.models.department import Department
from app.models.doctor import Doctor
from app.schemas.appointment import AppointmentCreate
from app.services.email_service import send_appointment_email

IST = ZoneInfo("Asia/Kolkata")

# In-memory session store for conversation history & demo state
_SESSIONS: dict[str, dict[str, Any]] = {}


# Returns or initializes the in-memory conversation history and deterministic Demo Mode
# state machine for a given chat `session_id`.
def _get_session(session_id: str) -> dict[str, Any]:
    if session_id not in _SESSIONS:
        _SESSIONS[session_id] = {
            "history": [],
            "demo_state": {
                "step": "idle",
                "doctor_id": None,
                "doctor_name": None,
                "department_id": None,
                "department_name": None,
                "date": None,
                "time": None,
                "patient_name": None,
                "phone": None,
                "email": None,
            },
        }
    return _SESSIONS[session_id]


# ---------------------------------------------------------------------------
# 7 Validated Backend Tool Functions (used by BOTH Gemini & Demo Mode)
# ---------------------------------------------------------------------------

# Tool 1: Lists all hospital departments for Maya to answer department inquiries.
def tool_get_departments(db: Session) -> list[dict[str, Any]]:
    depts = db.query(Department).order_by(Department.name).all()
    return [
        {
            "id": d.id,
            "name": d.name,
            "tagline": d.tagline,
            "head_doctor": d.head_doctor,
        }
        for d in depts
    ]


# Tool 2: Searches available doctors by optional department or keyword (name/specialty/qualification).
def tool_get_doctors(
    db: Session, department: str | None = None, search: str | None = None
) -> list[dict[str, Any]]:
    query = db.query(Doctor).filter(Doctor.is_available == True)  # noqa: E712
    doctors = query.order_by(Doctor.name).all()
    if department:
        dep_q = department.strip().lower()
        doctors = [
            d
            for d in doctors
            if d.department_id.lower() == dep_q
            or (d.department and dep_q in d.department.name.lower())
        ]
    if search:
        s_q = search.strip().lower()
        doctors = [
            d
            for d in doctors
            if s_q in d.name.lower()
            or s_q in d.specialty.lower()
            or s_q in d.qualification.lower()
            or (d.department and s_q in d.department.name.lower())
        ]
    return [
        {
            "id": d.id,
            "name": d.name,
            "department_id": d.department_id,
            "department_name": d.department.name if d.department else "",
            "specialty": d.specialty,
            "qualification": d.qualification,
            "experience_years": d.experience_years,
            "consultation_fee": d.consultation_fee,
            "languages": json.loads(d.languages_json or "[]"),
            "consultation_room": d.consultation_room or "Main OPD Block",
            "profile_image": d.profile_image,
            "profile_url": f"/doctors/{d.id}",
            "available_days": json.loads(d.available_days_json),
        }
        for d in doctors
    ]


# Tool 3: Fetches full profile details, fee, room, and schedule for a specific doctor.
def tool_get_doctor_details(db: Session, doctor_id: str) -> dict[str, Any]:
    d = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not d:
        return {"error": "Doctor not found"}
    return {
        "id": d.id,
        "name": d.name,
        "department_id": d.department_id,
        "department_name": d.department.name if d.department else "",
        "specialty": d.specialty,
        "qualification": d.qualification,
        "experience_years": d.experience_years,
        "consultation_fee": d.consultation_fee,
        "is_available": d.is_available,
        "languages": json.loads(d.languages_json or "[]"),
        "consultation_room": d.consultation_room or "Main OPD Block",
        "profile_url": f"/doctors/{d.id}",
        "available_days": json.loads(d.available_days_json),
        "available_slots": json.loads(d.available_slots_json),
    }


# Tool 4: Checks real-time open slots for a doctor on a given date (IST), excluding booked slots.
def tool_check_available_slots(db: Session, doctor_id: str, date: str) -> dict[str, Any]:
    try:
        parsed = datetime.strptime(date, "%Y-%m-%d").date()
    except ValueError:
        return {"error": "Invalid date format. Use YYYY-MM-DD."}

    today_ist = datetime.now(IST).date()
    if parsed < today_ist:
        return {"error": "Cannot check slots for a past date (Asia/Kolkata)."}

    d = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not d:
        return {"error": "Doctor not found"}
    if not d.is_available:
        return {"doctor_id": d.id, "doctor_name": d.name, "date": date, "available_slots": []}

    all_slots: list[str] = json.loads(d.available_slots_json)
    booked = {
        r[0]
        for r in db.query(Appointment.appointment_time)
        .filter(
            Appointment.doctor_id == doctor_id,
            Appointment.appointment_date == date,
            Appointment.status != "cancelled",
        )
        .all()
    }
    available = [s for s in all_slots if s not in booked]
    return {
        "doctor_id": d.id,
        "doctor_name": d.name,
        "department_id": d.department_id,
        "department_name": d.department.name if d.department else "",
        "consultation_fee": d.consultation_fee,
        "date": date,
        "available_slots": available,
    }


def tool_create_appointment(
    db: Session,
    patient_name: str,
    phone: str,
    email: str,
    doctor_id: str,
    date: str,
    time: str,
) -> dict[str, Any]:
    doctor = db.query(Doctor).filter(Doctor.id == doctor_id).first()
    if not doctor:
        return {"error": "Doctor not found"}
    if not doctor.is_available:
        return {"error": "Doctor is currently unavailable"}

    try:
        validated = AppointmentCreate(
            patient_name=patient_name,
            phone=phone,
            email=email,
            doctor_id=doctor.id,
            department_id=doctor.department_id,
            appointment_date=date,
            appointment_time=time,
            consent_given=True,
        )
    except Exception as exc:
        return {"error": f"Validation error: {exc}"}

    valid_slots = json.loads(doctor.available_slots_json)
    if validated.appointment_time not in valid_slots:
        return {"error": "Selected time slot is not in doctor's schedule"}

    duplicate = (
        db.query(Appointment)
        .filter(
            Appointment.doctor_id == doctor.id,
            Appointment.appointment_date == validated.appointment_date,
            Appointment.status != "cancelled",
            (Appointment.phone == validated.phone) | (Appointment.email == validated.email),
        )
        .first()
    )
    if duplicate:
        return {
            "error": f"You already have an active appointment ({duplicate.id}) with {doctor.name} on {validated.appointment_date}."
        }

    appt_id = f"CC-{validated.appointment_date.replace('-', '')}-{secrets.token_hex(2).upper()}"
    appt = Appointment(
        id=appt_id,
        patient_name=validated.patient_name,
        phone=validated.phone,
        email=validated.email,
        doctor_id=doctor.id,
        department_id=doctor.department_id,
        appointment_date=validated.appointment_date,
        appointment_time=validated.appointment_time,
        booking_source="chatbot",
        status="confirmed",
    )
    try:
        db.add(appt)
        db.commit()
        db.refresh(appt)
    except IntegrityError:
        db.rollback()
        return {"error": "This slot was just booked by another patient. Please pick another time."}

    send_appointment_email(db, appt, "confirmation")
    dept = db.query(Department).filter(Department.id == doctor.department_id).first()
    return {
        "id": appt.id,
        "patient_name": appt.patient_name,
        "phone": appt.phone,
        "email": appt.email,
        "doctor_id": doctor.id,
        "doctor_name": doctor.name,
        "department_name": dept.name if dept else "",
        "appointment_date": appt.appointment_date,
        "appointment_time": appt.appointment_time,
        "consultation_fee": doctor.consultation_fee,
        "status": appt.status,
    }


def tool_get_appointment(db: Session, appointment_id: str) -> dict[str, Any]:
    appt = db.query(Appointment).filter(Appointment.id == appointment_id.strip().upper()).first()
    if not appt:
        return {"error": "Appointment not found"}
    doc = db.query(Doctor).filter(Doctor.id == appt.doctor_id).first()
    dept = db.query(Department).filter(Department.id == appt.department_id).first()
    return {
        "id": appt.id,
        "patient_name": appt.patient_name,
        "doctor_name": doc.name if doc else "",
        "department_name": dept.name if dept else "",
        "appointment_date": appt.appointment_date,
        "appointment_time": appt.appointment_time,
        "status": appt.status,
    }


def tool_cancel_appointment(
    db: Session, appointment_id: str, verification_details: str
) -> dict[str, Any]:
    appt = db.query(Appointment).filter(Appointment.id == appointment_id.strip().upper()).first()
    if not appt:
        return {"error": "Appointment not found"}
    if appt.status == "cancelled":
        return {"error": "Appointment is already cancelled"}

    ver = verification_details.strip().lower()
    ver_digits = re.sub(r"\D", "", ver)
    appt_digits = re.sub(r"\D", "", appt.phone)
    if ver != appt.email.lower() and (not ver_digits or ver_digits != appt_digits):
        return {"error": "Verification failed. Phone number or email does not match this appointment."}

    appt.status = "cancelled"
    db.commit()
    send_appointment_email(db, appt, "cancellation")
    return {"id": appt.id, "status": "cancelled", "message": f"Appointment {appt.id} has been cancelled."}


# ---------------------------------------------------------------------------
# Gemini API Tool Definitions & Runner
# ---------------------------------------------------------------------------

def _build_gemini_tools():
    return types.Tool(
        function_declarations=[
            types.FunctionDeclaration(
                name="get_departments",
                description="List all hospital departments at CityCare Hospital.",
                parameters={"type": "OBJECT", "properties": {}},
            ),
            types.FunctionDeclaration(
                name="get_doctors",
                description="Search and list available doctors, optionally filtered by department name/ID or search query (name, specialization, qualification).",
                parameters={
                    "type": "OBJECT",
                    "properties": {
                        "department": {"type": "STRING", "description": "Department name or ID"},
                        "search": {"type": "STRING", "description": "Optional name or specialization keyword"},
                    },
                },
            ),
            types.FunctionDeclaration(
                name="get_doctor_details",
                description="Get full details for a specific doctor by doctor_id.",
                parameters={
                    "type": "OBJECT",
                    "properties": {"doctor_id": {"type": "STRING"}},
                    "required": ["doctor_id"],
                },
            ),
            types.FunctionDeclaration(
                name="check_available_slots",
                description="Check real available appointment slots for a doctor on a given YYYY-MM-DD date.",
                parameters={
                    "type": "OBJECT",
                    "properties": {
                        "doctor_id": {"type": "STRING"},
                        "date": {"type": "STRING", "description": "YYYY-MM-DD"},
                    },
                    "required": ["doctor_id", "date"],
                },
            ),
            types.FunctionDeclaration(
                name="create_appointment",
                description="Book an appointment ONLY after the patient has explicitly confirmed the summary.",
                parameters={
                    "type": "OBJECT",
                    "properties": {
                        "patient_name": {"type": "STRING"},
                        "phone": {"type": "STRING"},
                        "email": {"type": "STRING"},
                        "doctor_id": {"type": "STRING"},
                        "date": {"type": "STRING", "description": "YYYY-MM-DD"},
                        "time": {"type": "STRING", "description": "e.g. 09:30 AM"},
                    },
                    "required": ["patient_name", "phone", "email", "doctor_id", "date", "time"],
                },
            ),
            types.FunctionDeclaration(
                name="get_appointment",
                description="Look up an existing appointment by its Appointment ID (e.g. CC-20261226-ABCD).",
                parameters={
                    "type": "OBJECT",
                    "properties": {"appointment_id": {"type": "STRING"}},
                    "required": ["appointment_id"],
                },
            ),
            types.FunctionDeclaration(
                name="cancel_appointment",
                description="Cancel an appointment after verifying the patient's phone number or email.",
                parameters={
                    "type": "OBJECT",
                    "properties": {
                        "appointment_id": {"type": "STRING"},
                        "verification_details": {
                            "type": "STRING",
                            "description": "Registered phone or email",
                        },
                    },
                    "required": ["appointment_id", "verification_details"],
                },
            ),
        ]
    )

SYSTEM_PROMPT = """You are Maya, the friendly, professional AI Receptionist at CityCare Hospital (a demonstration hospital).
Rules:
1. Never diagnose medical conditions or prescribe medication. Suggest appropriate departments based on stated concerns.
2. For urgent/life-threatening symptoms (chest pain, severe bleeding, breathing difficulty), immediately advise calling +91 80 4567 8911 or visiting Emergency.
3. Never invent doctor details, fees, available slots, or appointment IDs. Always use the provided tools.
4. Use Asia/Kolkata (IST) dates.
5. Before calling create_appointment, collect patient_name, phone, and email, present a clear summary, and ask for explicit confirmation."""


def _execute_tool(db: Session, name: str, args: dict[str, Any]) -> tuple[Any, str | None, Any | None]:
    if name == "get_departments":
        return tool_get_departments(db), None, None
    if name == "get_doctors":
        docs = tool_get_doctors(db, args.get("department"), args.get("search"))
        return docs, "doctors" if docs else None, docs if docs else None
    if name == "get_doctor_details":
        return tool_get_doctor_details(db, args["doctor_id"]), None, None
    if name == "check_available_slots":
        res = tool_check_available_slots(db, args["doctor_id"], args["date"])
        if "error" not in res and res.get("available_slots"):
            return res, "slots", res
        return res, None, None
    if name == "create_appointment":
        res = tool_create_appointment(
            db,
            args["patient_name"],
            args["phone"],
            args["email"],
            args["doctor_id"],
            args["date"],
            args["time"],
        )
        if "error" not in res:
            return res, "confirmation", res
        return res, None, None
    if name == "get_appointment":
        res = tool_get_appointment(db, args["appointment_id"])
        if "error" not in res:
            return res, "appointment", res
        return res, None, None
    if name == "cancel_appointment":
        return tool_cancel_appointment(db, args["appointment_id"], args["verification_details"]), None, None
    return {"error": f"Unknown tool {name}"}, None, None


# Executes a live Gemini 3.5 Flash Lite conversation turn with up to 5 tool-calling rounds.
# Appends user/model turns to session history and surfaces structured UI cards (`doctors`, `slots`, etc.).
def _run_gemini(db: Session, session: dict[str, Any], user_message: str, api_key: str) -> dict[str, Any]:
    client = genai.Client(api_key=api_key)
    history: list[types.Content] = session["history"]
    history.append(
        types.Content(role="user", parts=[types.Part.from_text(text=user_message)])
    )

    ui_type = None
    ui_data = None
    today_str = datetime.now(IST).strftime("%Y-%m-%d")

    for _ in range(5):
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=history,
            config=types.GenerateContentConfig(
                system_instruction=f"{SYSTEM_PROMPT}\nToday's date (IST): {today_str}.",
                tools=[_build_gemini_tools()],
                temperature=0.4,
            ),
        )

        candidate = response.candidates[0] if response.candidates else None
        if candidate and candidate.content:
            history.append(candidate.content)

        if not response.function_calls:
            return {
                "mode": "gemini",
                "reply": response.text or "How can I assist you further?",
                "ui_type": ui_type,
                "ui_data": ui_data,
            }

        tool_response_parts = []
        for fn_call in response.function_calls:
            args = dict(fn_call.args) if fn_call.args else {}
            result, t_type, t_data = _execute_tool(db, fn_call.name, args)
            if t_type:
                ui_type, ui_data = t_type, t_data
            tool_response_parts.append(
                types.Part.from_function_response(
                    name=fn_call.name,
                    response={"result": result},
                )
            )
        history.append(types.Content(role="user", parts=tool_response_parts))

    return {
        "mode": "gemini",
        "reply": "I'm sorry, that took too many steps. Could you please rephrase your request?",
        "ui_type": ui_type,
        "ui_data": ui_data,
    }


# ---------------------------------------------------------------------------
# Deterministic Demo Mode Receptionist (when GEMINI_API_KEY is absent)
# ---------------------------------------------------------------------------

def _run_demo_mode(db: Session, session: dict[str, Any], user_message: str) -> dict[str, Any]:
    msg = user_message.strip()
    q = msg.lower()
    st = session["demo_state"]
    tomorrow = (datetime.now(IST).date() + timedelta(days=1)).isoformat()

    # 1. Emergency check
    if any(w in q for w in ["chest pain", "breathing", "unconscious", "bleeding", "emergency"]):
        return {
            "mode": "demo",
            "reply": "⚠️ If you or someone nearby is experiencing urgent or life-threatening symptoms, please call our 24/7 Emergency Helpline immediately at +91 80 4567 8911 or visit our Emergency Department.",
            "ui_type": None,
            "ui_data": None,
        }

    # 2. Explicit confirmation step
    if st["step"] == "awaiting_confirmation":
        if any(w in q for w in ["confirm", "yes", "book it", "proceed", "ok"]):
            res = tool_create_appointment(
                db,
                st["patient_name"],
                st["phone"],
                st["email"],
                st["doctor_id"],
                st["date"],
                st["time"],
            )
            st["step"] = "idle"
            if "error" in res:
                return {"mode": "demo", "reply": f"❌ {res['error']}", "ui_type": None, "ui_data": None}
            return {
                "mode": "demo",
                "reply": f"Your appointment is confirmed! Your Appointment ID is {res['id']}.",
                "ui_type": "confirmation",
                "ui_data": res,
            }
        if any(w in q for w in ["no", "cancel", "change"]):
            st["step"] = "idle"
            return {
                "mode": "demo",
                "reply": "No problem! I've cancelled this draft. Let me know how else I can help.",
                "ui_type": None,
                "ui_data": None,
            }

    # 3. Collecting patient details
    if st["step"] == "collecting_details":
        email_match = re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", msg)
        phone_match = re.search(r"(\+?\d[\d\s-]{8,14}\d)", msg)
        if email_match and phone_match:
            email = email_match.group(0)
            phone = phone_match.group(0).strip()
            name_part = msg.replace(email, "").replace(phone, "").replace(",", " ").strip()
            name = re.sub(r"\s+", " ", name_part) or "Demo Patient"
            st["patient_name"] = name
            st["phone"] = phone
            st["email"] = email
            st["step"] = "awaiting_confirmation"
            summary = {
                "patient_name": name,
                "phone": phone,
                "email": email,
                "doctor_id": st["doctor_id"],
                "doctor_name": st["doctor_name"],
                "department_name": st["department_name"],
                "date": st["date"],
                "time": st["time"],
            }
            return {
                "mode": "demo",
                "reply": "Please review your booking summary below and type 'Confirm' to finalize your appointment:",
                "ui_type": "summary",
                "ui_data": summary,
            }
        return {
            "mode": "demo",
            "reply": "Please share your full name, 10-digit phone number, and email address (e.g. 'Aarav Sharma, 9876543210, aarav@example.com').",
            "ui_type": None,
            "ui_data": None,
        }

    # 4. Lookup / Cancel appointment
    id_match = re.search(r"CC-\d{8}-[A-Z0-9]{4}", msg.upper())
    if id_match:
        appt_id = id_match.group(0)
        if "cancel" in q:
            msg_without_id = msg.upper().replace(appt_id, "")
            email_m = re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", msg)
            phone_m = re.search(r"(\+?\d[\d\s-]{8,14}\d)", msg_without_id)
            ver = email_m.group(0) if email_m else (phone_m.group(0) if phone_m else "")
            if not ver:
                return {
                    "mode": "demo",
                    "reply": f"To cancel {appt_id}, please include your registered phone number or email for verification.",
                    "ui_type": None,
                    "ui_data": None,
                }
            res = tool_cancel_appointment(db, appt_id, ver)
            return {
                "mode": "demo",
                "reply": res.get("message") or res.get("error", ""),
                "ui_type": None,
                "ui_data": None,
            }
        res = tool_get_appointment(db, appt_id)
        if "error" in res:
            return {"mode": "demo", "reply": res["error"], "ui_type": None, "ui_data": None}
        return {
            "mode": "demo",
            "reply": f"Here are the details for {appt_id}:",
            "ui_type": "appointment",
            "ui_data": res,
        }

    # 5. Slot selection (e.g. "09:30 AM")
    time_match = re.search(r"\b(\d{1,2}:\d{2}\s*(?:AM|PM))\b", msg, re.IGNORECASE)
    if time_match and st.get("doctor_id"):
        st["time"] = time_match.group(1).upper()
        st["date"] = st["date"] or tomorrow
        st["step"] = "collecting_details"
        return {
            "mode": "demo",
            "reply": f"Great! I've noted {st['doctor_name']} on {st['date']} at {st['time']} (IST). Please enter your full name, phone number, and email address (e.g. 'Aarav Sharma, 9876543210, aarav@example.com').",
            "ui_type": None,
            "ui_data": None,
        }

    # 6. Doctor selection by name or ID
    all_docs = tool_get_doctors(db)
    for d in all_docs:
        if d["id"] in q or d["name"].lower().replace("dr. ", "") in q:
            st["doctor_id"] = d["id"]
            st["doctor_name"] = d["name"]
            st["department_id"] = d["department_id"]
            st["department_name"] = d["department_name"]
            st["date"] = tomorrow
            slots_res = tool_check_available_slots(db, d["id"], tomorrow)
            return {
                "mode": "demo",
                "reply": f"{d['name']} ({d['department_name']}, Fee: ₹{d['consultation_fee']}) has the following available slots for {tomorrow} (IST). Click a slot below:",
                "ui_type": "slots",
                "ui_data": slots_res,
            }

    # 7. Department / concern matching
    dept_keywords = {
        "cardiology": ["cardio", "heart", "bp", "blood pressure"],
        "neurology": ["neuro", "brain", "migraine", "headache", "nerve"],
        "orthopaedics": ["ortho", "bone", "joint", "knee", "back pain", "fracture"],
        "dermatology": ["derma", "skin", "rash", "acne", "hair"],
        "paediatrics": ["paed", "pediatric", "child", "baby", "kid"],
        "general medicine": ["general", "fever", "cold", "diabetes", "physician"],
        "gynaecology": ["gynae", "gynec", "women", "pregnancy", "pcos"],
        "dentistry": ["dent", "tooth", "teeth", "smile"],
    }
    for dept_name, kws in dept_keywords.items():
        if any(kw in q for kw in kws):
            docs = tool_get_doctors(db, dept_name)
            return {
                "mode": "demo",
                "reply": f"Based on your query, here are our available specialists in {dept_name.title()}. Select a doctor to view their available slots:",
                "ui_type": "doctors",
                "ui_data": docs,
            }

    # 8. List departments
    if "department" in q:
        depts = tool_get_departments(db)
        lines = "\n".join(f"• {d['name']} — {d['tagline']}" for d in depts)
        return {
            "mode": "demo",
            "reply": f"We have 8 specialized departments at CityCare Hospital:\n{lines}\n\nWhich department or doctor would you like to book with?",
            "ui_type": None,
            "ui_data": None,
        }

    # 9. Search by specialization / fee / experience / general doctor query
    if any(w in q for w in ["fee", "cost", "charge", "price"]):
        lines = "\n".join(
            f"• {d['name']} ({d['department_name']}, {d['experience_years']} yrs) — ₹{d['consultation_fee']}"
            for d in all_docs[:10]
        )
        more_note = f"\n…and {len(all_docs) - 10} more doctors in our Directory." if len(all_docs) > 10 else ""
        return {
            "mode": "demo",
            "reply": f"Here are consultation fees for our available doctors:{chr(10)}{lines}{more_note}\n\nSelect any doctor below to view their profile or check slots:",
            "ui_type": "doctors",
            "ui_data": all_docs[:6],
        }

    # Try matching specialization or name fragments from user message
    stop_words = {"find", "search", "show", "me", "a", "an", "the", "doctor", "doctors", "specialist", "for", "with", "in", "about", "profile", "who", "is"}
    terms = [t for t in re.findall(r"[a-z]{4,}", q) if t not in stop_words]
    if terms:
        matched_docs = []
        for term in terms:
            for doc in tool_get_doctors(db, search=term):
                if doc["id"] not in {m["id"] for m in matched_docs}:
                    matched_docs.append(doc)
        if matched_docs:
            return {
                "mode": "demo",
                "reply": f"I found {len(matched_docs)} specialist(s) matching your query. Click View Profile for full details or View Slots to book:",
                "ui_type": "doctors",
                "ui_data": matched_docs[:6],
            }

    # 10. Default greeting / show doctors
    if any(w in q for w in ["book", "appointment", "doctor", "specialist"]):
        return {
            "mode": "demo",
            "reply": f"We have {len(all_docs)} available specialists across 8 departments. Here are a few to get started — ask for any department to see its full team:",
            "ui_type": "doctors",
            "ui_data": all_docs[:6],
        }

    return {
        "mode": "demo",
        "reply": "Hello! I'm Maya, your CityCare Hospital Receptionist (Demo Mode). You can ask me about departments, doctors & fees, book an appointment, or check/cancel an existing booking using your Appointment ID.",
        "ui_type": None,
        "ui_data": None,
    }


# Main entry point called by POST /api/chat. Uses live Gemini when GEMINI_API_KEY and
# `google-genai` are available; otherwise falls back safely to the deterministic Demo Mode.
def process_chat_message(db: Session, session_id: str, message: str) -> dict[str, Any]:
    session = _get_session(session_id)
    gemini_key = (getattr(settings, "GEMINI_API_KEY", "") or os.getenv("GEMINI_API_KEY", "")).strip()
    if gemini_key and genai is not None and types is not None:
        try:
            return _run_gemini(db, session, message, gemini_key)
        except Exception as exc:
            import logging
            logging.getLogger(__name__).warning("Gemini API call failed, falling back to Demo Mode: %s", exc)
            # Safe fallback to Demo Mode if Gemini API fails
            res = _run_demo_mode(db, session, message)
            res["reply"] = f"[Gemini API unavailable — using Demo Mode]\n{res['reply']}"
            return res
    return _run_demo_mode(db, session, message)
