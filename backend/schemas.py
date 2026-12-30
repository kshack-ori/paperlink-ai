
from pydantic import BaseModel


# Student registration details
class UserCreate(BaseModel):
    username: str
    email: str
    password: str


# Response after successful registration
class UserResponse(BaseModel):
    id: int
    username: str
    email: str

    class Config:
        from_attributes = True

# Student login details
class UserLogin(BaseModel):
    email: str
    password: str