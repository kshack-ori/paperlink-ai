from sqlalchemy import (
    Column, Integer, String, ForeignKey,
    DateTime, UniqueConstraint
)
from database import Base
from datetime import datetime


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False)
    email = Column(String(100), unique=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)


class Workspace(Base):
    __tablename__ = "workspaces"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    join_code = Column(String(20), unique=True, nullable=False)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class WorkspaceMember(Base):
    __tablename__ = "workspace_members"

    id = Column(Integer, primary_key=True, index=True)
    workspace_id = Column(Integer, ForeignKey("workspaces.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    role = Column(String(20), nullable=False, default="member")
    joined_at = Column(DateTime, default=datetime.utcnow)

    __table_args__ = (
        UniqueConstraint("workspace_id", "user_id"),
    )


class Channel(Base):
    __tablename__ = "channels"

    id = Column(Integer, primary_key=True, index=True)
    workspace_id = Column(Integer, ForeignKey("workspaces.id"), nullable=False)
    name = Column(String(100), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True)
    workspace_id = Column(Integer, ForeignKey("workspaces.id"), nullable=False)
    channel_id = Column(Integer, ForeignKey("channels.id"), nullable=True)
    reply_to_message_id = Column(
        Integer,
        ForeignKey("messages.id"),
        nullable=True
)
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    content = Column(String, nullable=False)
    category = Column(String(20), default="social", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    is_pinned = Column(Integer, default=0, nullable=False)
    pinned_at = Column(DateTime, nullable=True)

class Material(Base):
    __tablename__ = "materials"

    id = Column(Integer, primary_key=True, index=True)
    workspace_id = Column(Integer, ForeignKey("workspaces.id"), nullable=False)
    channel_id = Column(Integer, ForeignKey("channels.id"), nullable=False)
    uploader_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    filename = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_type = Column(String(100), nullable=False)

    status = Column(String(20), nullable=False, default="pending")
    error_message = Column(String(1000), nullable=True)

    uploaded_at = Column(DateTime, default=datetime.utcnow)


    # ==========================================
# STUDY QUESTION MODEL
# ==========================================

class StudyQuestion(Base):
    __tablename__ = "study_questions"

    id = Column(Integer, primary_key=True, index=True)
    workspace_id = Column(Integer, ForeignKey("workspaces.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    subject = Column(String(100), nullable=False)
    question = Column(String(5000), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


# ==========================================
# STUDY ANSWER MODEL
# ==========================================

class StudyAnswer(Base):
    __tablename__ = "study_answers"

    id = Column(Integer, primary_key=True, index=True)
    question_id = Column(Integer, ForeignKey("study_questions.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    answer = Column(String(5000), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    # ==========================================
# MESSAGE REACTION MODEL
# ==========================================

class MessageReaction(Base):
    __tablename__ = "message_reactions"

    id = Column(Integer, primary_key=True, index=True)
    message_id = Column(
        Integer,
        ForeignKey("messages.id"),
        nullable=False
    )
    user_id = Column(
        Integer,
        ForeignKey("users.id"),
        nullable=False
    )
    reaction = Column(String(20), nullable=False)

    __table_args__ = (
        UniqueConstraint(
            "message_id",
            "user_id",
            "reaction",
            name="unique_message_user_reaction"
        ),
    )