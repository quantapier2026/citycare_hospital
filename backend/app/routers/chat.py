from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import limiter
from app.schemas.chat import ChatMessageIn, ChatResponseOut
from app.services.ai_receptionist import process_chat_message

router = APIRouter(prefix="/api/chat", tags=["AI Receptionist"])


@router.post("", response_model=ChatResponseOut)
@limiter.limit("30/minute")
def chat_with_receptionist(
    request: Request,
    payload: ChatMessageIn,
    db: Session = Depends(get_db),
):
    result = process_chat_message(db, payload.session_id, payload.message)
    return ChatResponseOut(
        session_id=payload.session_id,
        mode=result["mode"],
        reply=result["reply"],
        ui_type=result.get("ui_type"),
        ui_data=result.get("ui_data"),
    )
