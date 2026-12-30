from pydantic import BaseModel, Field
from datetime import datetime


# Student Registration
class UserCreate(BaseModel):
    username: str
    email: str
    password: str


# Student Response
class UserResponse(BaseModel):
    id: int
    username: str
    email: str

    class Config:
        from_attributes = True


# Student Login
class UserLogin(BaseModel):
    email: str
    password: str


# Workspace Creation
class WorkspaceCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)


# Workspace Joining
class WorkspaceJoin(BaseModel):
    join_code: str


# Workspace Response
class WorkspaceResponse(BaseModel):
    id: int
    name: str
    join_code: str
    created_by: int
    created_at: datetime

    class Config:
        from_attributes = True


# Send Message
class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)


# Message Response
class MessageResponse(BaseModel):
    id: int
    workspace_id: int
    sender_id: int
    content: str
    created_at: datetime

    class Config:
        from_attributes = True