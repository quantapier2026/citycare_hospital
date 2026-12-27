from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


# Singleton configuration table (id=1) storing hospital contact details,
# booking rules, and AI receptionist (Maya) settings managed in the Admin Dashboard.
class HospitalSettings(Base):
    __tablename__ = "hospital_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    hospital_name: Mapped[str] = mapped_column(String(150), nullable=False, default="CityCare Hospital")
    logo_url: Mapped[str] = mapped_column(String(500), nullable=False, default="")
    address: Mapped[str] = mapped_column(
        String(300), nullable=False, default="42 Healthcare Boulevard, Bengaluru"
    )
    phone: Mapped[str] = mapped_column(String(40), nullable=False, default="+91 80 4567 8900")
    emergency_phone: Mapped[str] = mapped_column(String(40), nullable=False, default="+91 80 4567 8999")
    email: Mapped[str] = mapped_column(String(150), nullable=False, default="care@citycarehospital.demo")
    operating_hours: Mapped[str] = mapped_column(
        String(160), nullable=False, default="OPD: Mon-Sat 08:00 AM - 08:00 PM | Emergency: 24/7"
    )
    cancellation_hours_notice: Mapped[int] = mapped_column(Integer, nullable=False, default=2)
    max_bookings_per_day: Mapped[int] = mapped_column(Integer, nullable=False, default=5)
    chatbot_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    chatbot_welcome_message: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        default="Hello! I'm Maya, CityCare Hospital's AI receptionist. I can help you find doctors, check consultation fees, and book or manage appointments.",
    )
    chatbot_behavior_note: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        default="Assist with hospital information, doctor lookup, and appointment scheduling only. Never diagnose medical conditions or prescribe medicines.",
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )


# Stores hospital FAQ entries managed by admins and surfaced in ChatbotModule.
class HospitalFAQ(Base):
    __tablename__ = "hospital_faqs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    question: Mapped[str] = mapped_column(String(300), nullable=False)
    answer: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False, default="General")
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )


# Logs each AI receptionist query, mode (`gemini`/`demo`), UI card type, and resolution status.
class ChatbotInteraction(Base):
    __tablename__ = "chatbot_interactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    user_query: Mapped[str] = mapped_column(String(500), nullable=False)
    mode: Mapped[str] = mapped_column(String(20), nullable=False, default="demo")
    ui_type: Mapped[str | None] = mapped_column(String(40), nullable=True)
    resolved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )


# Tracks actual payment transactions for appointments; Financials & Analytics
# query this table directly and never invent revenue from doctor consultation fees.
class PaymentRecord(Base):
    __tablename__ = "payment_records"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    appointment_id: Mapped[str] = mapped_column(String(30), nullable=False, index=True)
    amount: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(10), nullable=False, default="INR")
    method: Mapped[str] = mapped_column(String(40), nullable=False, default="cash")
    status: Mapped[str] = mapped_column(String(25), nullable=False, default="pending")  # paid|pending|refunded
    reference_id: Mapped[str] = mapped_column(String(100), nullable=False, default="")
    notes: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
