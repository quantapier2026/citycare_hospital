from sqlalchemy import ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


# Stores admin-blocked dates or individual time slots for a doctor (e.g., leave or surgery).
# When `blocked_time` is None, the entire date is blocked for that doctor.
class DoctorBlockedSlot(Base):
    __tablename__ = "doctor_blocked_slots"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    doctor_id: Mapped[str] = mapped_column(ForeignKey("doctors.id"), nullable=False)
    blocked_date: Mapped[str] = mapped_column(String(10), nullable=False)  # YYYY-MM-DD
    blocked_time: Mapped[str | None] = mapped_column(String(20), nullable=True)  # None = whole day
    reason: Mapped[str] = mapped_column(String(200), nullable=False, default="Admin blocked")
