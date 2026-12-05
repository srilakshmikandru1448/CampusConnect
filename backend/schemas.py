from pydantic import BaseModel, ConfigDict


# Lost and Found Schemas
class ItemCreate(BaseModel):
    item_name: str
    category: str
    description: str | None = None
    location: str
    date: str
    item_type: str
    student_id: int | None = None


class ItemResponse(ItemCreate):
    id: int
    status: str = "Active"
    image_path: str | None = None

    model_config = ConfigDict(from_attributes=True)


# Student Registration Schema
class StudentCreate(BaseModel):
    full_name: str
    email: str
    password: str


# Student Login Schema
class StudentLogin(BaseModel):
    email: str
    password: str


# Student Response Schema
class StudentResponse(BaseModel):
    id: int
    full_name: str
    email: str

    model_config = ConfigDict(from_attributes=True)