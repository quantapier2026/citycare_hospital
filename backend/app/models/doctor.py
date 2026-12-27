from sqlalchemy import Boolean, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


# ORM model representing a hospital physician.
# Stores specialty, qualifications, consultation fee, JSON-encoded schedule/languages,
# and links to the parent Department and all booked Appointment records.
class Doctor(Base):
    __tablename__ = "doctors"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    department_id: Mapped[str] = mapped_column(ForeignKey("departments.id"), nullable=False)
    specialty: Mapped[str] = mapped_column(String(150), nullable=False)
    qualification: Mapped[str] = mapped_column(String(200), nullable=False)
    experience_years: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    consultation_fee: Mapped[int] = mapped_column(Integer, nullable=False, default=500)
    profile_image: Mapped[str] = mapped_column(String(500), nullable=False)
    bio: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_available: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    languages_json: Mapped[str] = mapped_column(Text, nullable=False, default='["English", "Hindi"]')
    consultation_room: Mapped[str] = mapped_column(String(160), nullable=False, default="Main OPD Block")
    available_days_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    available_slots_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")

    department = relationship("Department", back_populates="doctors")
    appointments = relationship("Appointment", back_populates="doctor")
