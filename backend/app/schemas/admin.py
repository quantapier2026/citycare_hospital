from pydantic import BaseModel, Field


class AdminLoginRequest(BaseModel):
    username: str = Field(min_length=2, max_length=80)
    password: str = Field(min_length=4, max_length=128)


class AdminTokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    username: str
    full_name: str = "Hospital Administrator"
    role: str = "super_admin"
    doctor_id: str | None = None
