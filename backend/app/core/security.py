from datetime import datetime, timedelta, timezone
import hashlib
import secrets
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
import jwt
from passlib.context import CryptContext
from slowapi import Limiter
from slowapi.util import get_remote_address
from sqlalchemy.orm import Session
from app.core.config import settings
from app.core.database import get_db

# Password hashing context (bcrypt), optional Bearer extractor, SlowAPI rate limiter,
# and in-memory revoked JWT set used across admin and patient authentication.
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer_scheme = HTTPBearer(auto_error=False)
limiter = Limiter(key_func=get_remote_address)
_REVOKED_TOKENS: set[str] = set()
PATIENT_COOKIE_NAME = "citycare_patient_token"


# Marks a raw JWT string as revoked on logout so it cannot be reused before expiry.
def revoke_token(token: str) -> None:
    _REVOKED_TOKENS.add(token)


# Returns a one-way SHA-256 hex digest for storing reset tokens safely in the database.
def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


# Hashes a plain-text password using bcrypt before storing it in the database.
def hash_password(password: str) -> str:
    return pwd_context.hash(password)


# Verifies a plain-text password against a stored bcrypt hash during login.
def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


# Generates a signed HS256 JWT for admin/staff users with an explicit role and unique jti.
def create_access_token(
    subject: str,
    role: str = "super_admin",
    expires_delta: timedelta | None = None,
) -> str:
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    payload = {"sub": subject, "role": role, "exp": expire, "jti": secrets.token_hex(8)}
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)


# Generates a signed HS256 JWT for a patient account tied to a PatientSession row (`jti`),
# returning both the encoded token and its UTC expiration timestamp.
def create_patient_token(
    patient_id: str, jti: str, expires_delta: timedelta | None = None
) -> tuple[str, datetime]:
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    payload = {"sub": patient_id, "role": "patient", "exp": expire, "jti": jti}
    token = jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return token, expire


# FastAPI dependency that validates an admin Bearer JWT, rejects revoked or patient tokens,
# and returns the authenticated staff username.
def get_current_admin(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> str:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing authentication token",
        )
    if credentials.credentials in _REVOKED_TOKENS:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has been revoked",
        )
    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.SECRET_KEY,
            algorithms=[settings.ALGORITHM],
        )
        if payload.get("role") == "patient":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Admin access required",
            )
        username: str | None = payload.get("sub")
        if not username:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
        return username
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token expired")
    except jwt.PyJWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")


# FastAPI dependency that resolves the full active AdminUser ORM row for RBAC checks.
def get_current_admin_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    from app.models.admin import AdminUser

    username = get_current_admin(credentials)
    user = db.query(AdminUser).filter(AdminUser.username == username).first()
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Staff account is inactive or no longer exists",
        )
    return user


# Role-based access control (RBAC) dependency factory.
# Restricts an endpoint to staff accounts whose `role` is in `allowed_roles`.
def require_roles(*allowed_roles: str):
    def _dep(admin_user=Depends(get_current_admin_user)):
        if admin_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Permission denied. Required role: {', '.join(allowed_roles)}",
            )
        return admin_user

    return _dep


# Extracts a patient JWT from either the Authorization Bearer header or the HttpOnly cookie.
def _extract_patient_token(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None,
) -> str | None:
    if credentials and credentials.credentials:
        return credentials.credentials
    cookie_token = request.cookies.get(PATIENT_COOKIE_NAME)
    if cookie_token:
        return cookie_token
    return None


# Validates a patient JWT against the active `PatientSession` table, checking revocation,
# expiration, and whether the patient account is active. Returns `(Patient, PatientSession)` or `(None, None)`.
def _resolve_patient_from_token(token: str, db: Session):
    from app.models.patient import Patient, PatientSession

    if token in _REVOKED_TOKENS:
        return None, None
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    except jwt.PyJWTError:
        return None, None

    if payload.get("role") != "patient":
        return None, None

    patient_id: str | None = payload.get("sub")
    jti: str | None = payload.get("jti")
    if not patient_id or not jti:
        return None, None

    session = (
        db.query(PatientSession)
        .filter(
            PatientSession.id == jti,
            PatientSession.patient_id == patient_id,
            PatientSession.revoked == False,  # noqa: E712
        )
        .first()
    )
    if not session:
        return None, None

    now_utc = datetime.now(timezone.utc)
    exp = session.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp <= now_utc:
        return None, None

    patient = (
        db.query(Patient)
        .filter(Patient.id == patient_id, Patient.is_active == True)  # noqa: E712
        .first()
    )
    if not patient:
        return None, None
    return patient, session


def get_current_patient(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    token = _extract_patient_token(request, credentials)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please log in to the Patient Portal.",
        )
    patient, _ = _resolve_patient_from_token(token, db)
    if not patient:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your session has expired or is invalid. Please log in again.",
        )
    if not patient.email_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email verification required. Please verify your email address before accessing the Patient Portal.",
        )
    return patient


def get_optional_patient(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    token = _extract_patient_token(request, credentials)
    if not token:
        return None
    patient, _ = _resolve_patient_from_token(token, db)
    return patient


def get_patient_session_from_request(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    token = _extract_patient_token(request, credentials)
    if not token:
        return None, None, None
    patient, session = _resolve_patient_from_token(token, db)
    return patient, session, token
