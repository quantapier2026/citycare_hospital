from typing import Any
from pydantic import BaseModel, Field


class ChatMessageIn(BaseModel):
    session_id: str = Field(min_length=4, max_length=100)
    message: str = Field(min_length=1, max_length=2000)


class ChatResponseOut(BaseModel):
    session_id: str
    mode: str  # "gemini" | "demo"
    reply: str
    ui_type: str | None = None
    # Supported ui_type values:
    # "doctors" | "slots" | "summary" | "confirmation" | "appointment"
    # "my_appointments" | "reschedule_slots" | "reschedule_summary" | "rescheduled"
    # "cancel_summary" | "cancelled" | "auth_required"
    ui_data: Any | None = None
