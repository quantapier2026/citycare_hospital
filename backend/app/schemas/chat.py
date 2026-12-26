from typing import Any
from pydantic import BaseModel, Field


class ChatMessageIn(BaseModel):
    session_id: str = Field(min_length=4, max_length=100)
    message: str = Field(min_length=1, max_length=2000)


class ChatResponseOut(BaseModel):
    session_id: str
    mode: str  # "claude" or "demo"
    reply: str
    ui_type: str | None = None  # "doctors" | "slots" | "summary" | "confirmation" | "appointment"
    ui_data: Any | None = None
