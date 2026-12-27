from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import limiter
from app.models.hms import ChatbotInteraction, HospitalSettings
from app.schemas.chat import ChatMessageIn, ChatResponseOut
from app.services.ai_receptionist import process_chat_message

router = APIRouter(prefix="/api/chat", tags=["AI Receptionist"])


# Public AI Receptionist (Maya) endpoint, rate-limited to 30 requests/minute per IP.
# Checks if the admin has paused the chatbot, delegates to `process_chat_message`,
# and records interaction analytics (without storing PII) in `chatbot_interactions`.
@router.post("", response_model=ChatResponseOut)
@limiter.limit("30/minute")
def chat_with_receptionist(
    request: Request,
    payload: ChatMessageIn,
    db: Session = Depends(get_db),
):
    cfg = db.query(HospitalSettings).filter(HospitalSettings.id == 1).first()
    if cfg and not cfg.chatbot_enabled:
        return ChatResponseOut(
            session_id=payload.session_id,
            mode="demo",
            reply="Our AI Receptionist is currently paused by the hospital administrator. Please use the Book Appointment page or call our 24/7 helpline.",
            ui_type=None,
            ui_data=None,
        )

    result = process_chat_message(db, payload.session_id, payload.message)
    try:
        resolved = not (
            "couldn't" in result["reply"].lower()
            or "sorry" in result["reply"].lower()
            or "not sure" in result["reply"].lower()
        )
        db.add(
            ChatbotInteraction(
                session_id=payload.session_id[:120],
                user_query=payload.message[:500],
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
