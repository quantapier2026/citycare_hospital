# Application settings loader using Pydantic BaseSettings.
# Reads environment variables from backend/.env (and host environment) so secrets
# and deployment-specific values (database URL, JWT key, email/AI keys) stay out of code.
from pydantic_settings import BaseSettings, SettingsConfigDict


# Defines all typed configuration fields with safe local development defaults.
# Connected throughout the backend via the shared `settings` singleton below.
class Settings(BaseSettings):
    DATABASE_URL: str = "sqlite:///./citycare.db"
    SECRET_KEY: str = "citycare-dev-secret-key-2026-change-in-prod"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    TIMEZONE: str = "Asia/Kolkata"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"
    ADMIN_DEFAULT_USERNAME: str = "admin"
    ADMIN_DEFAULT_PASSWORD: str = "CityCareAdmin@2026"
    GEMINI_API_KEY: str = ""
    ANTHROPIC_API_KEY: str = ""
    EMAIL_MODE: str = "dev"  # "dev" or "smtp"
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    RESEND_API_KEY: str = ""
    EMAIL_FROM: str = "CityCare Hospital <onboarding@resend.dev>"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # Converts the comma-separated CORS_ORIGINS string into a clean list of allowed origins
    # used by FastAPI's CORSMiddleware in main.py.
    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


# Shared configuration instance imported across routers, models, and services.
settings = Settings()
