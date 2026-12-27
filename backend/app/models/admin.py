from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


# ORM model for hospital staff and administrator accounts (`super_admin`,
# `hospital_admin`, `receptionist`, `doctor`), used by HMS RBAC authentication.
class AdminUser(Base):
    __tablename__ = "admin_users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False, default="Hospital Administrator")
    email: Mapped[str] = mapped_column(String(150), nullable=False, default="")
    # super_admin | hospital_admin | receptionist | doctor
    role: Mapped[str] = mapped_column(String(30), nullable=False, default="super_admin")
    doctor_id: Mapped[str | None] = mapped_column(String(50), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
