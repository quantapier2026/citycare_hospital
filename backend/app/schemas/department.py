from pydantic import BaseModel


class DepartmentOut(BaseModel):
    id: str
    name: str
    tagline: str
    description: str
    image: str
    head_doctor: str
    treatments: list[str]
