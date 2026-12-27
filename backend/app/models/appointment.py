from datetime import datetime, timezone
from sqlalchemy import DateTime, ForeignKey, Index, String, text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


# ORM model representing a scheduled patient consultation.
# Links optionally to a registered Patient (`patient_id`) and enforces double-booking
# prevention at the database level via the partial unique index `uq_active_doctor_slot`.
class Appointment(Base):
    __tablename__ = "appointments"

    id: Mapped[str] = mapped_column(String(30), primary_key=True)
    patient_name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone: Mapped[str] = mapped_column(String(25), nullable=False)
    email: Mapped[str] = mapped_column(String(150), nullable=False)
    doctor_id: Mapped[str] = mapped_column(ForeignKey("doctors.id"), nullable=False)
    department_id: Mapped[str] = mapped_column(ForeignKey("departments.id"), nullable=False)
    appointment_date: Mapped[str] = mapped_column(String(10), nullable=False)  # YYYY-MM-DD
    appointment_time: Mapped[str] = mapped_column(String(20), nullable=False)  # e.g. 09:30 AM
    booking_source: Mapped[str] = mapped_column(String(20), nullable=False, default="website")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="confirmed")
    patient_id: Mapped[str | None] = mapped_column(
        ForeignKey("patients.id", ondelete="SET NULL"), nullable=True, index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )

    doctor = relationship("Doctor", back_populates="appointments")
    patient = relationship("Patient", back_populates="appointments")

    # Partial unique index ensuring the same doctor cannot have two non-cancelled
    # appointments at the exact same date and time slot.
    __table_args__ = (
        Index(
            "uq_active_doctor_slot",
            "doctor_id",
            "appointment_date",
            "appointment_time",
            unique=True,
            sqlite_where=text("status != 'cancelled'"),
        ),
    )
