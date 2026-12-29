import re
from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_optional_patient, limiter
from app.models.hms import ChatbotInteraction, HospitalSettings
from app.models.patient import Patient
from app.schemas.chat import ChatMessageIn, ChatResponseOut
from app.services.ai_receptionist import process_chat_message

router = APIRouter(prefix="/api/chat", tags=["AI Receptionist"])


def _redact_pii(text: str) -> str:
    """Strips email addresses and phone numbers before persisting chat analytics logs."""
    redacted = re.sub(r"[\w.+-]+@[\w-]+\.[\w.-]+", "[email]", text)
    redacted = re.sub(r"\+?\d[\d\s-]{8,14}\d", "[phone]", redacted)
    return redacted[:500]


# Public/authenticated AI Appointment Assistant (Maya) endpoint, rate-limited to 30/min per IP.
# Resolves optional patient identity for authenticated booking/reschedule/cancel workflows
# and redacts PII before storing interaction analytics.
@router.post("", response_model=ChatResponseOut)
@limiter.limit("30/minute")
def chat_with_receptionist(
    request: Request,
    payload: ChatMessageIn,
    db: Session = Depends(get_db),
    current_patient: Patient | None = Depends(get_optional_patient),
):
    cfg = db.query(HospitalSettings).filter(HospitalSettings.id == 1).first()
    if cfg and not cfg.chatbot_enabled:
        return ChatResponseOut(
            session_id=payload.session_id,
            mode="demo",
            reply="Our AI Appointment Assistant is currently paused by the hospital administrator. Please use the Book Appointment page or call our 24/7 helpline.",
            ui_type=None,
            ui_data=None,
        )

    result = process_chat_message(
        db,
        payload.session_id,
        payload.message,
        current_patient=current_patient,
    )
    try:
        resolved = not (
            "couldn't" in result["reply"].lower()
            or "sorry" in result["reply"].lower()
            or "not sure" in result["reply"].lower()
            or "unable to" in result["reply"].lower()
        )
        db.add(
            ChatbotInteraction(
                session_id=payload.session_id[:120],
                user_query=_redact_pii(payload.message),
                mode=result.get("mode", "demo"),
                ui_type=result.get("ui_type"),
                resolved=resolved,
            )
        )
        db.commit()
    except Exception:
        db.rollback()

    return ChatResponseOut(
        session_id=payload.session_id,
        mode=result["mode"],
        reply=result["reply"],
        ui_type=result.get("ui_type"),
        ui_data=result.get("ui_data"),
    )
