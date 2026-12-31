from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, BackgroundTasks
from fastapi.responses import FileResponse
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from database import engine, Base, get_db, SessionLocal
from fastapi.middleware.cors import CORSMiddleware
from datetime import datetime
import secrets
import os

import models
import schemas
from backend.ai_service.ingestion_service import ingest_material
from backend.ai_service.embedding_model import generate_embeddings
from backend.ai_service.vector_store import search_chunks
from backend.ai_service.gemini_service import (
    generate_grounded_answer,
    insufficient_response
)
from backend.ai_service.classification_service import classify_message
from security import (
    hash_password,
    verify_password,
    create_access_token,
    verify_access_token
)

# ==========================================
# BACKGROUND PDF INGESTION
# ==========================================

def process_material_background(
    material_id: int,
    workspace_id: int,
    channel_id: int,
    file_path: str,
    filename: str
):
    db = SessionLocal()

    try:
        material = db.query(models.Material).filter(
            models.Material.id == material_id
        ).first()

        if not material:
            return

        material.status = "processing"
        material.error_message = None
        db.commit()

        result = ingest_material(
            material_id=material_id,
            workspace_id=workspace_id,
            channel_id=channel_id,
            file_path=file_path,
            filename=filename
        )

        if result.get("status") == "ready":
            material.status = "ready"
            material.error_message = None
        else:
            material.status = "failed"
            material.error_message = result.get(
                "message",
                "PDF processing failed."
            )

        db.commit()

    except Exception as error:
        db.rollback()

        material = db.query(models.Material).filter(
            models.Material.id == material_id
        ).first()

        if material:
            material.status = "failed"
            material.error_message = str(error)[:1000]
            db.commit()

    finally:
        db.close()



# ==========================================
# CREATE DATABASE TABLES
# ==========================================

Base.metadata.create_all(bind=engine)


# ==========================================
# CREATE FASTAPI APPLICATION
# ==========================================

app = FastAPI(
    title="PaperLink AI",
    description="Academic collaboration and AI assistance platform",
    version="1.0.0"
)


oauth2_scheme = OAuth2PasswordBearer(tokenUrl="token")


# ==========================================
# CORS CONFIGURATION
# ==========================================

allowed_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,"
    "http://127.0.0.1:5173,"
    "http://localhost:4173,"
    "http://127.0.0.1:4173"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in allowed_origins.split(",")
        if origin.strip()
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ==========================================
# HOME API
# ==========================================

@app.get("/")
def home():
    return {
        "message": "Welcome to PaperLink AI!",
        "status": "Backend is running successfully"
    }


@app.get("/health")
def health_check():
    return {"status": "healthy"}


# ==========================================
# STUDENT REGISTRATION API
# ==========================================

@app.post("/register", response_model=schemas.UserResponse)
def register_user(
    user: schemas.UserCreate,
    db: Session = Depends(get_db)
):

    existing_user = db.query(models.User).filter(
        models.User.email == user.email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Email already registered"
        )

    existing_username = db.query(models.User).filter(
        models.User.username == user.username
    ).first()

    if existing_username:
        raise HTTPException(
            status_code=400,
            detail="Username already taken"
        )

    hashed_password = hash_password(user.password)

    new_user = models.User(
        username=user.username,
        email=user.email,
        hashed_password=hashed_password
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return new_user


# ==========================================
# STUDENT LOGIN API
# ==========================================

@app.post("/login")
def login_user(
    user: schemas.UserLogin,
    db: Session = Depends(get_db)
):

    db_user = db.query(models.User).filter(
        models.User.email == user.email
    ).first()

    if not db_user or not verify_password(
        user.password,
        db_user.hashed_password
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    access_token = create_access_token(
        data={"sub": db_user.email}
    )

    return {
        "access_token": access_token,
        "token_type": "bearer"
    }


# ==========================================
# SWAGGER OAUTH2 LOGIN
# ==========================================

@app.post("/token")
def login_for_access_token(
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):

    db_user = db.query(models.User).filter(
        models.User.email == form_data.username
    ).first()

    if not db_user or not verify_password(
        form_data.password,
        db_user.hashed_password
    ):
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password"
        )

    access_token = create_access_token(
        data={"sub": db_user.email}
    )

    return {
        "access_token": access_token,
        "token_type": "bearer"
    }


# ==========================================
# JWT AUTHENTICATION
# ==========================================

def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
):

    email = verify_access_token(token)

    if email is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )

    user = db.query(models.User).filter(
        models.User.email == email
    ).first()

    if user is None:
        raise HTTPException(
            status_code=401,
            detail="User not found"
        )

    return user


# ==========================================
# GET CURRENT STUDENT
# ==========================================

@app.get("/me", response_model=schemas.UserResponse)
def get_me(
    current_user: models.User = Depends(get_current_user)
):
    return current_user


# ==========================================
# WORKSPACE CREATION API
# ==========================================

@app.post(
    "/workspaces",
    response_model=schemas.WorkspaceResponse
)
def create_workspace(
    workspace: schemas.WorkspaceCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    join_code = secrets.token_urlsafe(8)

    new_workspace = models.Workspace(
        name=workspace.name,
        join_code=join_code,
        created_by=current_user.id
    )

    try:
        db.add(new_workspace)
        db.flush()

        member = models.WorkspaceMember(
    workspace_id=new_workspace.id,
    user_id=current_user.id,
    role="admin"
)
        general_channel = models.Channel(
            workspace_id=new_workspace.id,
            name="General"
        )

        db.add(member)
        db.add(general_channel)

        db.commit()
        db.refresh(new_workspace)

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not create workspace"
        )

    return new_workspace


# ==========================================
# WORKSPACE JOINING API
# ==========================================

@app.post("/workspaces/join")
def join_workspace(
    data: schemas.WorkspaceJoin,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    workspace = db.query(models.Workspace).filter(
        models.Workspace.join_code == data.join_code
    ).first()

    if not workspace:
        raise HTTPException(
            status_code=404,
            detail="Workspace not found"
        )

    existing_member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace.id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if existing_member:
        raise HTTPException(
            status_code=400,
            detail="You are already a member"
        )

    new_member = models.WorkspaceMember(
        workspace_id=workspace.id,
        user_id=current_user.id,
        role="member"
    )

    db.add(new_member)
    db.commit()

    return {
        "message": "Successfully joined workspace",
        "workspace_id": workspace.id,
        "workspace_name": workspace.name
    }


# ==========================================
# GET ALL WORKSPACES API
# ==========================================

@app.get(
    "/workspaces",
    response_model=list[schemas.WorkspaceResponse]
)
def get_workspaces(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):

    workspaces = db.query(models.Workspace).join(
        models.WorkspaceMember,
        models.Workspace.id == models.WorkspaceMember.workspace_id
    ).filter(
        models.WorkspaceMember.user_id == current_user.id
    ).order_by(
        models.Workspace.created_at.desc()
    ).all()

    return workspaces


# ==========================================
# GET SINGLE WORKSPACE API
# ==========================================

@app.get(
    "/workspaces/{workspace_id}",
    response_model=schemas.WorkspaceResponse
)
def get_workspace(
    workspace_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):

    workspace = db.query(models.Workspace).filter(
        models.Workspace.id == workspace_id
    ).first()

    if not workspace:
        raise HTTPException(
            status_code=404,
            detail="Workspace not found"
        )

    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="You are not a member of this workspace"
        )

    return workspace

    # ==========================================
# UPDATE WORKSPACE DETAILS API
# ==========================================

@app.patch("/workspaces/{workspace_id}")
def update_workspace(
    workspace_id: int,
    data: schemas.WorkspaceUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):

    workspace = db.query(models.Workspace).filter(
        models.Workspace.id == workspace_id
    ).first()

    if not workspace:
        raise HTTPException(status_code=404, detail="Workspace not found")

    current_member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not current_member or current_member.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Only workspace admins can update workspace details"
        )

    new_name = data.name.strip()

    if not new_name:
        raise HTTPException(
            status_code=400,
            detail="Workspace name cannot be empty"
        )

    workspace.name = new_name

    db.commit()
    db.refresh(workspace)

    return {
        "message": "Workspace updated successfully",
        "workspace_id": workspace.id,
        "name": workspace.name
    }


# ==========================================
# GET WORKSPACE MEMBERS API
# ==========================================

@app.get("/workspaces/{workspace_id}/members")
def get_workspace_members(
    workspace_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):

    workspace = db.query(models.Workspace).filter(
        models.Workspace.id == workspace_id
    ).first()

    if not workspace:
        raise HTTPException(
            status_code=404,
            detail="Workspace not found"
        )

    current_member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not current_member:
        raise HTTPException(
            status_code=403,
            detail="You are not a member of this workspace"
        )

    members = db.query(
        models.WorkspaceMember,
        models.User
    ).join(
        models.User,
        models.WorkspaceMember.user_id == models.User.id
    ).filter(
        models.WorkspaceMember.workspace_id == workspace_id
    ).all()

    return [
        {
            "user_id": member.user_id,
            "username": user.username,
            "email": user.email,
            "role": member.role,
            "joined_at": member.joined_at
        }
        for member, user in members
    ]

    # ==========================================
# UPDATE WORKSPACE MEMBER ROLE API
# ==========================================

@app.patch("/workspaces/{workspace_id}/members/{user_id}/role")
def update_member_role(
    workspace_id: int,
    user_id: int,
    data: schemas.MemberRoleUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):

    # Check workspace exists
    workspace = db.query(models.Workspace).filter(
        models.Workspace.id == workspace_id
    ).first()

    if not workspace:
        raise HTTPException(status_code=404, detail="Workspace not found")

    # Check current user is admin
    current_member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not current_member or current_member.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Only workspace admins can update member roles"
        )

    # Find target member
    target_member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == user_id
    ).first()

    if not target_member:
        raise HTTPException(
            status_code=404,
            detail="Member not found in this workspace"
        )

    target_member.role = data.role

    db.commit()
    db.refresh(target_member)

    return {
        "message": "Member role updated successfully",
        "user_id": target_member.user_id,
        "role": target_member.role
    }

# ==========================================
# REMOVE WORKSPACE MEMBER API
# ==========================================

@app.delete("/workspaces/{workspace_id}/members/{user_id}")
def remove_workspace_member(
    workspace_id: int,
    user_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):

    # Check workspace exists
    workspace = db.query(models.Workspace).filter(
        models.Workspace.id == workspace_id
    ).first()

    if not workspace:
        raise HTTPException(status_code=404, detail="Workspace not found")

    # Check current user is admin
    current_member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not current_member or current_member.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Only workspace admins can remove members"
        )

    # Prevent admin from removing themselves
    if user_id == current_user.id:
        raise HTTPException(
            status_code=400,
            detail="Admins cannot remove themselves"
        )

    # Find target member
    target_member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == user_id
    ).first()

    if not target_member:
        raise HTTPException(status_code=404, detail="Member not found")

    # Prevent removal of the last admin
    if target_member.role == "admin":
        admin_count = db.query(models.WorkspaceMember).filter(
            models.WorkspaceMember.workspace_id == workspace_id,
            models.WorkspaceMember.role == "admin"
        ).count()

        if admin_count <= 1:
            raise HTTPException(
                status_code=400,
                detail="Cannot remove the last admin"
            )

    db.delete(target_member)
    db.commit()

    return {
        "message": "Member removed successfully",
        "user_id": user_id
    }    


# ==========================================
# CREATE CHANNEL API
# ==========================================

@app.post(
    "/workspaces/{workspace_id}/channels",
    response_model=schemas.ChannelResponse
)
def create_channel(
    workspace_id: int,
    data: schemas.ChannelCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(status_code=403, detail="Not a workspace member")

    channel = models.Channel(
        workspace_id=workspace_id,
        name=data.name.strip()
    )

    if not channel.name:
        raise HTTPException(status_code=400, detail="Channel name required")

    db.add(channel)

    try:
        db.commit()
        db.refresh(channel)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Channel already exists")

    return channel


# ==========================================
# GET ALL CHANNELS API
# ==========================================

@app.get(
    "/workspaces/{workspace_id}/channels",
    response_model=list[schemas.ChannelResponse]
)
def get_channels(
    workspace_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(status_code=403, detail="Not a workspace member")

    return db.query(models.Channel).filter(
        models.Channel.workspace_id == workspace_id
    ).all()


# ==========================================
# RENAME CHANNEL API
# ==========================================

@app.put(
    "/workspaces/{workspace_id}/channels/{channel_id}",
    response_model=schemas.ChannelResponse
)
def rename_channel(
    workspace_id: int,
    channel_id: int,
    data: schemas.ChannelCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(status_code=403, detail="Not a workspace member")

    channel = db.query(models.Channel).filter(
        models.Channel.id == channel_id,
        models.Channel.workspace_id == workspace_id
    ).first()

    if not channel:
        raise HTTPException(status_code=404, detail="Channel not found")

    if not data.name.strip():
        raise HTTPException(status_code=400, detail="Channel name required")

    channel.name = data.name.strip()

    try:
        db.commit()
        db.refresh(channel)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Channel name already exists")

    return channel


# ==========================================
# DELETE CHANNEL API
# ==========================================

@app.delete("/workspaces/{workspace_id}/channels/{channel_id}")
def delete_channel(
    workspace_id: int,
    channel_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(status_code=403, detail="Not a workspace member")

    channel = db.query(models.Channel).filter(
        models.Channel.id == channel_id,
        models.Channel.workspace_id == workspace_id
    ).first()

    if not channel:
        raise HTTPException(status_code=404, detail="Channel not found")

    if channel.name.lower() == "general":
        raise HTTPException(
            status_code=400,
            detail="General channel cannot be deleted"
        )

    materials = db.query(models.Material).filter(
        models.Material.channel_id == channel_id
    ).first()

    if materials:
        raise HTTPException(
            status_code=400,
            detail="Cannot delete channel containing materials"
        )

    db.query(models.Message).filter(
        models.Message.channel_id == channel_id
    ).update({"channel_id": None})

    db.delete(channel)
    db.commit()

    return {"message": "Channel deleted successfully"}

# ==========================================
# ==========================================
# MESSAGE CLASSIFICATION API
# ==========================================

@app.post(
    "/workspaces/{workspace_id}/messages/classify",
    response_model=schemas.MessageClassificationResponse
)
def classify_workspace_message(
    workspace_id: int,
    data: schemas.MessageClassificationRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    # Check workspace membership
    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="Not a workspace member"
        )

    # Validate channel belongs to workspace
    channel = db.query(models.Channel).filter(
        models.Channel.id == data.channel_id,
        models.Channel.workspace_id == workspace_id
    ).first()

    if not channel:
        raise HTTPException(
            status_code=404,
            detail="Channel not found in this workspace"
        )

    # Validate message content
    if not data.content.strip():
        raise HTTPException(
            status_code=422,
            detail="Message content cannot be empty"
        )

    # Classify message without creating or sending it
    try:
        result = classify_message(data.content)

    except RuntimeError:
        raise HTTPException(
            status_code=503,
            detail="Classification service is temporarily unavailable"
        )

    except ValueError:
        raise HTTPException(
            status_code=502,
            detail="Invalid classification response from AI provider"
        )

    return result
# SEND MESSAGE API
# ==========================================
@app.post("/workspaces/{workspace_id}/messages")
def send_message(
    workspace_id: int,
    data: schemas.MessageCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="Not a workspace member"
        )

    if data.channel_id is not None:
        channel = db.query(models.Channel).filter(
            models.Channel.id == data.channel_id,
            models.Channel.workspace_id == workspace_id
        ).first()

        if not channel:
            raise HTTPException(
                status_code=404,
                detail="Channel not found"
            )
    else:
        channel = db.query(models.Channel).filter(
            models.Channel.workspace_id == workspace_id,
            models.Channel.name == "General"
        ).first()

        if not channel:
            raise HTTPException(
                status_code=404,
                detail="General channel not found"
            )

    # Validate the message being replied to
    if data.reply_to_message_id is not None:
        original_message = db.query(models.Message).filter(
            models.Message.id == data.reply_to_message_id,
            models.Message.workspace_id == workspace_id,
            models.Message.channel_id == channel.id
        ).first()

        if not original_message:
            raise HTTPException(
                status_code=404,
                detail="Original message not found in this channel"
            )

    new_message = models.Message(
        workspace_id=workspace_id,
        channel_id=channel.id,
        sender_id=current_user.id,
        content=data.content,
        category=data.category,
        reply_to_message_id=data.reply_to_message_id
    )

    db.add(new_message)
    db.commit()
    db.refresh(new_message)

    return {
        "message": "Message sent successfully",
        "data": {
            "id": new_message.id,
            "workspace_id": new_message.workspace_id,
            "channel_id": new_message.channel_id,
            "reply_to_message_id": new_message.reply_to_message_id,
            "sender_id": new_message.sender_id,
            "sender_username": current_user.username,
            "content": new_message.content,
            "category": new_message.category,
            "created_at": new_message.created_at
        }
    }

# ==========================================
# GET MESSAGES API
# ==========================================

@app.get("/workspaces/{workspace_id}/messages")
def get_messages(
    workspace_id: int,
    channel_id: int = None,
    category: str = None,
    after_id: int = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="Not a workspace member"
        )

    query = db.query(
        models.Message,
        models.User.username
    ).join(
        models.User,
        models.Message.sender_id == models.User.id
    ).filter(
        models.Message.workspace_id == workspace_id
    )

    if channel_id is not None:
        channel = db.query(models.Channel).filter(
            models.Channel.id == channel_id,
            models.Channel.workspace_id == workspace_id
        ).first()

        if not channel:
            raise HTTPException(
                status_code=404,
                detail="Channel not found"
            )

        query = query.filter(
            models.Message.channel_id == channel_id
        )

    if category is not None:
        if category not in ["academic", "social"]:
            raise HTTPException(
                status_code=400,
                detail="Invalid category"
            )

        query = query.filter(
            models.Message.category == category
        )

    if after_id is not None:
        query = query.filter(
            models.Message.id > after_id
        )

    results = query.order_by(
        models.Message.created_at,
        models.Message.id
    ).all()

    return [
        {
            "id": message.id,
            "workspace_id": message.workspace_id,
            "channel_id": message.channel_id,
            "sender_id": message.sender_id,
            "sender_username": username,
            "content": message.content,
            "category": message.category,
            "created_at": message.created_at
        }
        for message, username in results
    ]

# ==========================================
# EDIT MESSAGE API
# ==========================================

@app.put("/workspaces/{workspace_id}/messages/{message_id}")
def edit_message(
    workspace_id: int,
    message_id: int,
    data: schemas.MessageUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="Not a workspace member"
        )

    message = db.query(models.Message).filter(
        models.Message.id == message_id,
        models.Message.workspace_id == workspace_id
    ).first()

    if not message:
        raise HTTPException(
            status_code=404,
            detail="Message not found"
        )

    if message.sender_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="You can only edit your own messages"
        )

    message.content = data.content

    db.commit()
    db.refresh(message)

    return {
        "message": "Message updated successfully",
        "data": {
            "id": message.id,
            "content": message.content,
            "workspace_id": message.workspace_id,
            "channel_id": message.channel_id,
            "sender_id": message.sender_id,
            "reply_to_message_id": message.reply_to_message_id,
            "category": message.category,
            "created_at": message.created_at
        }
    }

    # ==========================================
# DELETE MESSAGE API
# ==========================================

@app.delete("/workspaces/{workspace_id}/messages/{message_id}")
def delete_message(
    workspace_id: int,
    message_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="Not a workspace member"
        )

    message = db.query(models.Message).filter(
        models.Message.id == message_id,
        models.Message.workspace_id == workspace_id
    ).first()

    if not message:
        raise HTTPException(
            status_code=404,
            detail="Message not found"
        )

    if message.sender_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="You can only delete your own messages"
        )

    # Clear reply links to this message
    db.query(models.Message).filter(
        models.Message.reply_to_message_id == message_id
    ).update(
        {models.Message.reply_to_message_id: None},
        synchronize_session=False
    )

    db.delete(message)
    db.commit()

    return {
        "message": "Message deleted successfully"
    }

# ==========================================
# MATERIAL UPLOAD API
# ==========================================

@app.post(
    "/workspaces/{workspace_id}/materials/upload",
    response_model=schemas.MaterialResponse
)
def upload_material(
    workspace_id: int,
    channel_id: int,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):

    # Check workspace membership
    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="Not a workspace member"
        )

    # Check subject channel
    channel = db.query(models.Channel).filter(
        models.Channel.id == channel_id,
        models.Channel.workspace_id == workspace_id
    ).first()

    if not channel:
        raise HTTPException(
            status_code=404,
            detail="Channel not found"
        )

    # Allowed file types
    allowed_types = {
        ".pdf",
        ".doc",
        ".docx",
        ".png",
        ".jpg",
        ".jpeg"
    }

    original_name = os.path.basename(file.filename or "")
    extension = os.path.splitext(original_name)[1].lower()

    if extension not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="File type not supported"
        )

    # Limit file size to 10 MB
    content = file.file.read(10 * 1024 * 1024 + 1)

    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail="File size must not exceed 10 MB"
        )

    # Create upload directory
    upload_dir = os.path.join(
        os.path.dirname(os.path.abspath(__file__)),
        "uploads"
    )

    os.makedirs(upload_dir, exist_ok=True)

    # Generate a unique filename
    stored_name = secrets.token_hex(16) + extension
    file_path = os.path.join(upload_dir, stored_name)

    try:
        with open(file_path, "wb") as saved_file:
            saved_file.write(content)

        material = models.Material(
            workspace_id=workspace_id,
            channel_id=channel_id,
            uploader_id=current_user.id,
            filename=original_name,
            file_path=file_path,
            file_type=extension
        )

        db.add(material)
        db.commit()
        db.refresh(material)

        # Schedule AI processing for PDF files
        if extension == ".pdf":
            background_tasks.add_task(
                process_material_background,
                material.id,
                workspace_id,
                channel_id,
                file_path,
                original_name
            )
        else:
            material.status = "failed"
            material.error_message = (
                "AI processing currently supports PDF files only."
            )
            db.commit()
            db.refresh(material)

        return material

    except Exception:
        db.rollback()

        if os.path.exists(file_path):
            os.remove(file_path)

        raise HTTPException(
            status_code=500,
            detail="Material upload failed"
        )

    finally:
        file.file.close()

        # ==========================================
# GET ALL MATERIALS API
# ==========================================

@app.get(
    "/workspaces/{workspace_id}/materials",
    response_model=list[schemas.MaterialResponse]
)
def get_materials(
    workspace_id: int,
    channel_id: int = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="Not a workspace member"
        )

    query = db.query(models.Material).filter(
        models.Material.workspace_id == workspace_id
    )

    if channel_id is not None:
        channel = db.query(models.Channel).filter(
            models.Channel.id == channel_id,
            models.Channel.workspace_id == workspace_id
        ).first()

        if not channel:
            raise HTTPException(
                status_code=404,
                detail="Channel not found in this workspace"
            )

        query = query.filter(
            models.Material.channel_id == channel_id
        )

    return query.order_by(
        models.Material.uploaded_at.desc()
    ).all()

    # ==========================================
# DOWNLOAD MATERIAL API
# ==========================================

@app.get("/materials/{material_id}/download")
def download_material(
    material_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    material = db.query(models.Material).filter(
        models.Material.id == material_id
    ).first()

    if not material:
        raise HTTPException(
            status_code=404,
            detail="Material not found"
        )

    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == material.workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="Not a workspace member"
        )

    if not os.path.exists(material.file_path):
        raise HTTPException(
            status_code=404,
            detail="File not found"
        )

    return FileResponse(
        path=material.file_path,
        filename=material.filename
    )

    # ==========================================
# DELETE MATERIAL API
# ==========================================

@app.delete("/materials/{material_id}")
def delete_material(
    material_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    material = db.query(models.Material).filter(
        models.Material.id == material_id
    ).first()

    if not material:
        raise HTTPException(
            status_code=404,
            detail="Material not found"
        )

    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == material.workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="Not a workspace member"
        )

    if material.uploader_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="Only the uploader can delete this material"
        )

    if os.path.exists(material.file_path):
        os.remove(material.file_path)

    db.delete(material)
    db.commit()

    return {"message": "Material deleted successfully"}

    # ==========================================
# UPDATE MATERIAL STATUS API
# ==================================done

@app.patch("/materials/{material_id}/status")
def update_material_status(
    material_id: int,
    data: schemas.MaterialStatusUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):

    material = db.query(models.Material).filter(
        models.Material.id == material_id
    ).first()

    if not material:
        raise HTTPException(
            status_code=404,
            detail="Material not found"
        )

    # Only workspace admins can update material status
    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == material.workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member or member.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Only workspace admins can update material status"
        )

    material.status = data.status
    material.error_message = (
        data.error_message if data.status == "failed" else None
    )

    db.commit()
    db.refresh(material)

    return {
        "message": "Material status updated successfully",
        "material_id": material.id,
        "status": material.status,
        "error_message": material.error_message
    }

# ==========================================
@app.post("/workspaces/{workspace_id}/questions")
def create_study_question(
    workspace_id: int,
    question_data: schemas.StudyQuestionCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):

    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="You are not a member of this workspace"
        )

    question = models.StudyQuestion(
        workspace_id=workspace_id,
        user_id=current_user.id,
        subject=question_data.subject,
        question=question_data.question
    )

    db.add(question)
    db.commit()
    db.refresh(question)

    return question


@app.get("/workspaces/{workspace_id}/questions")
def get_study_questions(
    workspace_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):

    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="You are not a member of this workspace"
        )

    return db.query(models.StudyQuestion).filter(
        models.StudyQuestion.workspace_id == workspace_id
    ).order_by(models.StudyQuestion.created_at.desc()).all()


@app.post("/questions/{question_id}/answers")
def create_study_answer(
    question_id: int,
    answer_data: schemas.StudyAnswerCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):

    question = db.query(models.StudyQuestion).filter(
        models.StudyQuestion.id == question_id
    ).first()

    if not question:
        raise HTTPException(
            status_code=404,
            detail="Question not found"
        )

    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == question.workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="You are not a member of this workspace"
        )

    answer = models.StudyAnswer(
        question_id=question_id,
        user_id=current_user.id,
        answer=answer_data.answer
    )

    db.add(answer)
    db.commit()
    db.refresh(answer)

    return answer


@app.get("/questions/{question_id}/answers")
def get_study_answers(
    question_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):

    question = db.query(models.StudyQuestion).filter(
        models.StudyQuestion.id == question_id
    ).first()

    if not question:
        raise HTTPException(
            status_code=404,
            detail="Question not found"
        )

    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == question.workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="You are not a member of this workspace"
        )

    return db.query(models.StudyAnswer).filter(
        models.StudyAnswer.question_id == question_id
    ).order_by(models.StudyAnswer.created_at.asc()).all()


@app.post(
    "/workspaces/{workspace_id}/ai/ask",
    response_model=schemas.AIAnswerResponse
)
def ask_ai(
    workspace_id: int,
    request: schemas.AIQuestionRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    # 1. Verify workspace membership
    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="Not a workspace member"
        )

    # 2. Verify channel belongs to this workspace
    channel = db.query(models.Channel).filter(
        models.Channel.id == request.channel_id,
        models.Channel.workspace_id == workspace_id
    ).first()

    if not channel:
        raise HTTPException(
            status_code=404,
            detail="Channel not found in this workspace"
        )

    # 3. Get successfully processed materials
    ready_materials = db.query(models.Material).filter(
        models.Material.workspace_id == workspace_id,
        models.Material.channel_id == request.channel_id,
        models.Material.status == "ready"
    ).all()

    ready_material_ids = [
        material.id for material in ready_materials
    ]

    if not ready_material_ids:
        return insufficient_response()

    try:
        # 4. Generate question embedding
        query_embedding = generate_embeddings(
            [request.question]
        )[0]

        # 5. Retrieve relevant chunks
        retrieved_results = search_chunks(
            workspace_id=workspace_id,
            query_embedding=query_embedding,
            top_k=5,
            material_ids=ready_material_ids,
            channel_id=request.channel_id
        )

        # 6. Generate grounded answer with citations
        answer = generate_grounded_answer(
            request.question,
            retrieved_results
        )

        return answer

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="AI service is temporarily unavailable. Please try again."
        )


@app.post("/workspaces/{workspace_id}/messages/{message_id}/reactions")
def add_message_reaction(
    workspace_id: int,
    message_id: int,
    data: schemas.MessageReactionCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="Not a workspace member"
        )

    message = db.query(models.Message).filter(
        models.Message.id == message_id,
        models.Message.workspace_id == workspace_id
    ).first()

    if not message:
        raise HTTPException(
            status_code=404,
            detail="Message not found"
        )

    existing = db.query(models.MessageReaction).filter(
        models.MessageReaction.message_id == message_id,
        models.MessageReaction.user_id == current_user.id,
        models.MessageReaction.reaction == data.reaction
    ).first()

    if existing:
        raise HTTPException(
            status_code=409,
            detail="You have already added this reaction"
        )

    new_reaction = models.MessageReaction(
        message_id=message_id,
        user_id=current_user.id,
        reaction=data.reaction
    )

    db.add(new_reaction)
    db.commit()
    db.refresh(new_reaction)

    return {
        "message": "Reaction added successfully",
        "data": {
            "id": new_reaction.id,
            "message_id": new_reaction.message_id,
            "user_id": new_reaction.user_id,
            "reaction": new_reaction.reaction
        }
    }


@app.delete("/workspaces/{workspace_id}/messages/{message_id}/reactions/{reaction_id}")
def remove_message_reaction(
    workspace_id: int,
    message_id: int,
    reaction_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="Not a workspace member"
        )

    reaction = db.query(models.MessageReaction).join(
        models.Message,
        models.MessageReaction.message_id == models.Message.id
    ).filter(
        models.MessageReaction.id == reaction_id,
        models.MessageReaction.message_id == message_id,
        models.Message.workspace_id == workspace_id
    ).first()

    if not reaction:
        raise HTTPException(
            status_code=404,
            detail="Reaction not found"
        )

    if reaction.user_id != current_user.id:
        raise HTTPException(
            status_code=403,
            detail="You can only remove your own reactions"
        )

    db.delete(reaction)
    db.commit()

    return {
        "message": "Reaction removed successfully"
    }


@app.put("/workspaces/{workspace_id}/messages/{message_id}/pin")
def pin_message(
    workspace_id: int,
    message_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    # Check admin permission
    current_member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not current_member or current_member.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Only workspace admins can pin messages"
        )

    # Find message
    message = db.query(models.Message).filter(
        models.Message.id == message_id,
        models.Message.workspace_id == workspace_id
    ).first()

    if not message:
        raise HTTPException(
            status_code=404,
            detail="Message not found"
        )

    if message.is_pinned:
        raise HTTPException(
            status_code=409,
            detail="Message is already pinned"
        )

    message.is_pinned = 1
    message.pinned_at = datetime.utcnow()

    db.commit()
    db.refresh(message)

    return {
        "message": "Message pinned successfully",
        "message_id": message.id,
        "is_pinned": True,
        "pinned_at": message.pinned_at
    }


@app.delete("/workspaces/{workspace_id}/messages/{message_id}/pin")
def unpin_message(
    workspace_id: int,
    message_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    # Check admin permission
    current_member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not current_member or current_member.role != "admin":
        raise HTTPException(
            status_code=403,
            detail="Only workspace admins can unpin messages"
        )

    message = db.query(models.Message).filter(
        models.Message.id == message_id,
        models.Message.workspace_id == workspace_id
    ).first()

    if not message:
        raise HTTPException(
            status_code=404,
            detail="Message not found"
        )

    if not message.is_pinned:
        raise HTTPException(
            status_code=409,
            detail="Message is not pinned"
        )

    message.is_pinned = 0
    message.pinned_at = None

    db.commit()

    return {
        "message": "Message unpinned successfully",
        "message_id": message.id,
        "is_pinned": False
    }


@app.get("/workspaces/{workspace_id}/pinned-messages")
def get_pinned_messages(
    workspace_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    # Check workspace membership
    member = db.query(models.WorkspaceMember).filter(
        models.WorkspaceMember.workspace_id == workspace_id,
        models.WorkspaceMember.user_id == current_user.id
    ).first()

    if not member:
        raise HTTPException(
            status_code=403,
            detail="Not a workspace member"
        )

    results = db.query(
        models.Message,
        models.User.username
    ).join(
        models.User,
        models.Message.sender_id == models.User.id
    ).filter(
        models.Message.workspace_id == workspace_id,
        models.Message.is_pinned == 1
    ).order_by(
        models.Message.pinned_at.desc()
    ).all()

    return [
        {
            "id": message.id,
            "workspace_id": message.workspace_id,
            "channel_id": message.channel_id,
            "sender_id": message.sender_id,
            "sender_username": username,
            "content": message.content,
            "category": message.category,
            "is_pinned": bool(message.is_pinned),
            "pinned_at": message.pinned_at,
            "created_at": message.created_at
        }
        for message, username in results
    ]
