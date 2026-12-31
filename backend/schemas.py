from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional, Literal


# USER SCHEMAS

class UserCreate(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    email: str
    password: str = Field(min_length=6)


class UserResponse(BaseModel):
    id: int
    username: str
    email: str

    class Config:
        from_attributes = True


class UserLogin(BaseModel):
    email: str
    password: str


# WORKSPACE SCHEMAS

class WorkspaceCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)


class WorkspaceJoin(BaseModel):
    join_code: str


class WorkspaceResponse(BaseModel):
    id: int
    name: str
    join_code: str
    created_by: int
    created_at: datetime

    class Config:
        from_attributes = True


# CHANNEL SCHEMAS

class ChannelCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)


class ChannelResponse(BaseModel):
    id: int
    workspace_id: int
    name: str
    created_at: datetime

    class Config:
        from_attributes = True


# MESSAGE SCHEMAS
class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)
    channel_id: Optional[int] = None
    category: Literal["academic", "social"] = "social"
    reply_to_message_id: Optional[int] = None

class MessageUpdate(BaseModel):
    content: str = Field(min_length=1, max_length=5000)
class MessageResponse(BaseModel):
    id: int
    workspace_id: int
    channel_id: Optional[int] = None
    reply_to_message_id: Optional[int] = None
    sender_id: int
    content: str
    category: str
    created_at: datetime

    class Config:
        from_attributes = True

# MATERIAL SCHEMAS

class MaterialResponse(BaseModel):
    id: int
    workspace_id: int
    channel_id: int
    uploader_id: int
    filename: str
    file_type: str
    uploaded_at: datetime
    status: str
    error_message: Optional[str] = None

    class Config:
        from_attributes = True


class MaterialStatusUpdate(BaseModel):
    status: Literal["pending", "processing", "ready", "failed"]
    error_message: Optional[str] = None

class MemberRoleUpdate(BaseModel):
    role: Literal["admin", "member"]


class WorkspaceUpdate(BaseModel):
    name: str


class StudyQuestionCreate(BaseModel):
    subject: str = Field(min_length=1, max_length=100)
    question: str = Field(min_length=1, max_length=5000)


class StudyQuestionResponse(BaseModel):
    id: int
    workspace_id: int
    user_id: int
    subject: str
    question: str
    created_at: datetime

    class Config:
        from_attributes = True


class StudyAnswerCreate(BaseModel):
    answer: str = Field(min_length=1, max_length=5000)


class StudyAnswerResponse(BaseModel):
    id: int
    question_id: int
    user_id: int
    answer: str
    created_at: datetime

    class Config:
        from_attributes = True


class AIQuestionRequest(BaseModel):
    question: str = Field(min_length=1, max_length=5000)
    channel_id: int


class AISourceResponse(BaseModel):
    source_number: int
    filename: Optional[str] = None
    material_id: int
    page_number: int
    chunk_id: int
    excerpt: str


class AIAnswerResponse(BaseModel):
    answer: str
    grounded: bool
    evidence_status: Literal["sufficient", "insufficient", "uncertain"]
    sources: list[AISourceResponse]


class MessageReactionCreate(BaseModel):
    reaction: str = Field(min_length=1, max_length=20)
# MESSAGE CLASSIFICATION SCHEMAS

class MessageClassificationRequest(BaseModel):
    content: str = Field(min_length=1, max_length=5000)
    channel_id: int


class MessageClassificationResponse(BaseModel):
    category: Literal["academic", "social", "ambiguous"]
    reason: str
    requires_confirmation: bool