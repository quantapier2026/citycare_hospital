from sqlalchemy import Boolean, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


# ORM model representing a clinical medical department (e.g., Cardiology, Neurology).
# Stores display metadata, head doctor, JSON-encoded treatments list, and active status.
class Department(Base):
    __tablename__ = "departments"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    tagline: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    image: Mapped[str] = mapped_column(String(500), nullable=False)
    head_doctor: Mapped[str] = mapped_column(String(120), nullable=False)
    treatments_json: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    doctors = relationship("Doctor", back_populates="department")
