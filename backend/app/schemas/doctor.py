from pydantic import BaseModel


class DoctorOut(BaseModel):
    id: str
    name: str
    department_id: str
    department_name: str
    specialty: str
    qualification: str
    experience_years: int
    consultation_fee: int
    profile_image: str
    bio: str
    is_available: bool
    languages: list[str]
    consultation_room: str
    available_days: list[str]
    available_slots: list[str]
