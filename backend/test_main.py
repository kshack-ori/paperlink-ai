import pytest
import chromadb
from backend.ai_service import vector_store

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

import main
import models

from database import Base, get_db
from security import create_access_token


@pytest.fixture
def client(tmp_path, monkeypatch):

    test_engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool
    )

    TestingSessionLocal = sessionmaker(
        autocommit=False,
        autoflush=False,
        bind=test_engine
    )

    Base.metadata.create_all(bind=test_engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    main.app.dependency_overrides[get_db] = override_get_db
    monkeypatch.setattr(main, "SessionLocal", TestingSessionLocal)
        # Isolate AI vector storage during tests
    test_chroma_client = chromadb.PersistentClient(
        path=str(tmp_path / "chroma_db")
    )

    monkeypatch.setattr(
        vector_store,
        "client",
        test_chroma_client
    )

    # Keep uploaded test files separate from real project files
    monkeypatch.setattr(
        main,
        "__file__",
        str(tmp_path / "main.py")
    )

    with TestClient(main.app) as test_client:
        yield test_client

    main.app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=test_engine)
    test_engine.dispose()


@pytest.fixture
def auth_headers(client):

    db = next(
        main.app.dependency_overrides[get_db]()
    )

    user = models.User(
        username="teststudent",
        email="test@example.com",
        hashed_password="testpassword"
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(
        data={"sub": user.email}
    )

    db.close()

    return {
        "Authorization": f"Bearer {token}"
    }


@pytest.fixture
def workspace(client, auth_headers):

    response = client.post(
        "/workspaces",
        json={"name": "Test Workspace"},
        headers=auth_headers
    )

    assert response.status_code == 200

    return response.json()


def test_home(client):

    response = client.get("/")

    assert response.status_code == 200
    assert response.json()["status"] == "Backend is running successfully"


def test_health(client):

    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_protected_route(client):

    response = client.get("/me")

    assert response.status_code == 401


def test_get_current_user(client, auth_headers):

    response = client.get(
        "/me",
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["username"] == "teststudent"


def test_create_workspace(client, auth_headers):

    response = client.post(
        "/workspaces",
        json={"name": "Python"},
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["name"] == "Python"


def test_get_workspaces(client, auth_headers, workspace):

    response = client.get(
        "/workspaces",
        headers=auth_headers
    )

    assert response.status_code == 200
    assert len(response.json()) == 1


def test_get_single_workspace(
    client, auth_headers, workspace
):

    response = client.get(
        f"/workspaces/{workspace['id']}",
        headers=auth_headers
    )

    assert response.status_code == 200


def test_create_channel(
    client, auth_headers, workspace
):

    response = client.post(
        f"/workspaces/{workspace['id']}/channels",
        json={"name": "Python"},
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["name"] == "Python"


def test_send_message(
    client, auth_headers, workspace
):

    response = client.post(
        f"/workspaces/{workspace['id']}/messages",
        json={
            "content": "Hello students",
            "category": "academic"
        },
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["data"]["content"] == "Hello students"


def test_get_messages(
    client, auth_headers, workspace
):

    client.post(
        f"/workspaces/{workspace['id']}/messages",
        json={
            "content": "Python notes",
            "category": "academic"
        },
        headers=auth_headers
    )

    response = client.get(
        f"/workspaces/{workspace['id']}/messages?category=academic",
        headers=auth_headers
    )

    assert response.status_code == 200
    assert len(response.json()) == 1


def test_upload_material(
    client, auth_headers, workspace
):

    # Get the General channel
    channels = client.get(
        f"/workspaces/{workspace['id']}/channels",
        headers=auth_headers
    ).json()

    channel_id = channels[0]["id"]

    response = client.post(
        f"/workspaces/{workspace['id']}/materials/upload",
        params={"channel_id": channel_id},
        files={
            "file": (
                "notes.pdf",
                b"%PDF-1.4 Test PDF content",
                "application/pdf"
            )
        },
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["filename"] == "notes.pdf"


def test_get_materials(
    client, auth_headers, workspace
):

    channels = client.get(
        f"/workspaces/{workspace['id']}/channels",
        headers=auth_headers
    ).json()

    channel_id = channels[0]["id"]

    client.post(
        f"/workspaces/{workspace['id']}/materials/upload",
        params={"channel_id": channel_id},
        files={
            "file": (
                "notes.pdf",
                b"%PDF-1.4 Test PDF content",
                "application/pdf"
            )
        },
        headers=auth_headers
    )

    response = client.get(
        f"/workspaces/{workspace['id']}/materials",
        headers=auth_headers
    )

    assert response.status_code == 200
    assert len(response.json()) == 1


def test_material_download_and_delete(
    client, auth_headers, workspace
):

    channels = client.get(
        f"/workspaces/{workspace['id']}/channels",
        headers=auth_headers
    ).json()

    channel_id = channels[0]["id"]

    upload = client.post(
        f"/workspaces/{workspace['id']}/materials/upload",
        params={"channel_id": channel_id},
        files={
            "file": (
                "notes.pdf",
                b"%PDF-1.4 Test PDF content",
                "application/pdf"
            )
        },
        headers=auth_headers
    )

    material_id = upload.json()["id"]

    download = client.get(
        f"/materials/{material_id}/download",
        headers=auth_headers
    )

    assert download.status_code == 200

    delete = client.delete(
        f"/materials/{material_id}",
        headers=auth_headers
    )

    assert delete.status_code == 200

    check = client.get(
        f"/materials/{material_id}/download",
        headers=auth_headers
    )

    assert check.status_code == 404


def test_user_registration(client):
    response = client.post(
        "/register",
        json={
            "username": "newstudent",
            "email": "new@example.com",
            "password": "password123"
        }
    )

    assert response.status_code == 200
    assert response.json()["username"] == "newstudent"


def test_user_login(client):

    client.post(
        "/register",
        json={
            "username": "loginstudent",
            "email": "login@example.com",
            "password": "password123"
        }
    )

    response = client.post(
        "/login",
        json={
            "email": "login@example.com",
            "password": "password123"
        }
    )

    assert response.status_code == 200
    assert "access_token" in response.json()


def test_join_workspace(client, auth_headers, workspace):

    client.post(
        "/register",
        json={
            "username": "secondstudent",
            "email": "second@example.com",
            "password": "password123"
        }
    )

    login = client.post(
        "/login",
        json={
            "email": "second@example.com",
            "password": "password123"
        }
    )

    token = login.json()["access_token"]

    response = client.post(
        "/workspaces/join",
        json={"join_code": workspace["join_code"]},
        headers={"Authorization": f"Bearer {token}"}
    )

    assert response.status_code == 200


def test_rename_channel(client, auth_headers, workspace):

    channels = client.get(
        f"/workspaces/{workspace['id']}/channels",
        headers=auth_headers
    ).json()

    channel_id = channels[0]["id"]

    response = client.put(
        f"/workspaces/{workspace['id']}/channels/{channel_id}",
        json={"name": "Programming"},
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["name"] == "Programming"

def test_non_member_cannot_access_materials(client, auth_headers, workspace):

    client.post(
        "/register",
        json={
            "username": "outsider",
            "email": "outsider@example.com",
            "password": "password123"
        }
    )

    login = client.post(
        "/login",
        json={
            "email": "outsider@example.com",
            "password": "password123"
        }
    )

    token = login.json()["access_token"]

    response = client.get(
        f"/workspaces/{workspace['id']}/materials",
        headers={"Authorization": f"Bearer {token}"}
    )

    assert response.status_code == 403

def test_non_member_cannot_send_message(client, auth_headers, workspace):

    client.post(
        "/register",
        json={
            "username": "outsider2",
            "email": "outsider2@example.com",
            "password": "password123"
        }
    )

    login = client.post(
        "/login",
        json={
            "email": "outsider2@example.com",
            "password": "password123"
        }
    )

    token = login.json()["access_token"]

    response = client.post(
        f"/workspaces/{workspace['id']}/messages",
        json={
            "content": "Unauthorized message",
            "category": "academic"
        },
        headers={"Authorization": f"Bearer {token}"}
    )

    assert response.status_code == 403

def test_non_uploader_cannot_delete_material(client, auth_headers, workspace, tmp_path):
    db = next(main.app.dependency_overrides[get_db]())

    # Create another user
    user2 = models.User(
        username="anotherstudent",
        email="another@example.com",
        hashed_password="testpassword"
    )
    db.add(user2)
    db.commit()
    db.refresh(user2)

    # Add the second user to the workspace
    membership = models.WorkspaceMember(
        workspace_id=workspace["id"],
        user_id=user2.id
    )
    db.add(membership)
    db.commit()

    # Get the General channel
    channel = db.query(models.Channel).filter(
        models.Channel.workspace_id == workspace["id"],
        models.Channel.name == "General"
    ).first()

    # Create a sample material uploaded by the first user
    file_path = tmp_path / "sample.pdf"
    file_path.write_bytes(b"Sample PDF content")

    material = models.Material(
        workspace_id=workspace["id"],
        channel_id=channel.id,
        uploader_id=1,
        filename="sample.pdf",
        file_path=str(file_path),
        file_type=".pdf"
    )
    db.add(material)
    db.commit()
    db.refresh(material)

    material_id = material.id

    # Create a token for the second user
    token = create_access_token(data={"sub": user2.email})
    db.close()

    headers = {"Authorization": f"Bearer {token}"}

    # Try to delete the first user's material
    response = client.delete(
        f"/materials/{material_id}",
        headers=headers
    )

    assert response.status_code == 403
    assert file_path.exists()


def test_academic_social_message_separation(client, auth_headers, workspace):
    workspace_id = workspace["id"]

    # Send an academic message
    client.post(
        f"/workspaces/{workspace_id}/messages",
        json={
            "content": "Explain Python functions",
            "category": "academic"
        },
        headers=auth_headers
    )

    # Send a social message
    client.post(
        f"/workspaces/{workspace_id}/messages",
        json={
            "content": "Hello everyone",
            "category": "social"
        },
        headers=auth_headers
    )

    # Retrieve academic messages
    academic_response = client.get(
        f"/workspaces/{workspace_id}/messages?category=academic",
        headers=auth_headers
    )

    # Retrieve social messages
    social_response = client.get(
        f"/workspaces/{workspace_id}/messages?category=social",
        headers=auth_headers
    )

    assert academic_response.status_code == 200
    assert social_response.status_code == 200

    assert all(
        message["category"] == "academic"
        for message in academic_response.json()
    )

    assert all(
        message["category"] == "social"
        for message in social_response.json()
    )

def test_general_channel_cannot_be_deleted(client, auth_headers, workspace):
    workspace_id = workspace["id"]

    db = next(main.app.dependency_overrides[get_db]())

    channel = db.query(models.Channel).filter(
        models.Channel.workspace_id == workspace_id,
        models.Channel.name == "General"
    ).first()

    channel_id = channel.id
    db.close()

    response = client.delete(
        f"/workspaces/{workspace_id}/channels/{channel_id}",
        headers=auth_headers
    )

    assert response.status_code == 400
    assert response.json()["detail"] == "General channel cannot be deleted"


def test_channel_with_materials_cannot_be_deleted(client, auth_headers, workspace, tmp_path):
    workspace_id = workspace["id"]

    db = next(main.app.dependency_overrides[get_db]())

    channel = models.Channel(
        workspace_id=workspace_id,
        name="Python"
    )
    db.add(channel)
    db.commit()
    db.refresh(channel)

    file_path = tmp_path / "sample.pdf"
    file_path.write_bytes(b"Sample PDF content")

    material = models.Material(
        workspace_id=workspace_id,
        channel_id=channel.id,
        uploader_id=1,
        filename="sample.pdf",
        file_path=str(file_path),
        file_type=".pdf"
    )

    db.add(material)
    db.commit()

    channel_id = channel.id
    db.close()

    response = client.delete(
        f"/workspaces/{workspace_id}/channels/{channel_id}",
        headers=auth_headers
    )

    assert response.status_code == 400
    assert file_path.exists()

def test_channel_with_messages_can_be_deleted(client, auth_headers, workspace):
    workspace_id = workspace["id"]

    db = next(main.app.dependency_overrides[get_db]())

    channel = models.Channel(
        workspace_id=workspace_id,
        name="Python"
    )
    db.add(channel)
    db.commit()
    db.refresh(channel)

    message = models.Message(
        workspace_id=workspace_id,
        channel_id=channel.id,
        sender_id=1,
        content="Test message",
        category="academic"
    )
    db.add(message)
    db.commit()
    db.refresh(message)

    channel_id = channel.id
    message_id = message.id
    db.close()

    response = client.delete(
        f"/workspaces/{workspace_id}/channels/{channel_id}",
        headers=auth_headers
    )

    assert response.status_code == 200

    db = next(main.app.dependency_overrides[get_db]())
    saved_message = db.query(models.Message).filter(
        models.Message.id == message_id
    ).first()

    assert saved_message is not None
    assert saved_message.channel_id is None

    db.close()

def test_invalid_channel_material_filter(client, auth_headers, workspace):
    workspace_id = workspace["id"]

    response = client.get(
        f"/workspaces/{workspace_id}/materials?channel_id=999999",
        headers=auth_headers
    )

    assert response.status_code == 404

def test_invalid_message_category(client, auth_headers, workspace):
    response = client.post(
        f"/workspaces/{workspace['id']}/messages",
        headers=auth_headers,
        json={
            "content": "Test message",
            "category": "casual"
        }
    )

    assert response.status_code == 422

def test_non_member_cannot_download_material(
    client, auth_headers, workspace
):
    channels = client.get(
        f"/workspaces/{workspace['id']}/channels",
        headers=auth_headers
    ).json()

    channel_id = channels[0]["id"]

    upload = client.post(
        f"/workspaces/{workspace['id']}/materials/upload",
        params={"channel_id": channel_id},
        files={
            "file": (
                "notes.pdf",
                b"%PDF-1.4 Test PDF content",
                "application/pdf"
            )
        },
        headers=auth_headers
    )

    material_id = upload.json()["id"]

    client.post(
        "/register",
        json={
            "username": "downloadoutsider",
            "email": "downloadoutsider@example.com",
            "password": "password123"
        }
    )

    login = client.post(
        "/login",
        json={
            "email": "downloadoutsider@example.com",
            "password": "password123"
        }
    )

    token = login.json()["access_token"]

    response = client.get(
        f"/materials/{material_id}/download",
        headers={"Authorization": f"Bearer {token}"}
    )

    assert response.status_code == 403


def test_ai_ask_requires_authentication(client, workspace):
    response = client.post(
        f"/workspaces/{workspace['id']}/ai/ask",
        json={
            "question": "Explain Python",
            "channel_id": 1
        }
    )

    assert response.status_code == 401


def test_ai_ask_channel_not_found(
    client, auth_headers, workspace
):
    response = client.post(
        f"/workspaces/{workspace['id']}/ai/ask",
        json={
            "question": "Explain Python",
            "channel_id": 99999
        },
        headers=auth_headers
    )

    assert response.status_code == 404
    assert response.json()["detail"] == (
        "Channel not found in this workspace"
    )


def test_ai_ask_without_ready_materials(
    client, auth_headers, workspace
):
    channels = client.get(
        f"/workspaces/{workspace['id']}/channels",
        headers=auth_headers
    ).json()

    channel_id = channels[0]["id"]

    response = client.post(
        f"/workspaces/{workspace['id']}/ai/ask",
        json={
            "question": "Explain Python",
            "channel_id": channel_id
        },
        headers=auth_headers
    )

    assert response.status_code == 200

    data = response.json()

    assert data["grounded"] is False
    assert data["evidence_status"] == "insufficient"
    assert data["sources"] == []


def test_ai_ask_success(
    client, auth_headers, workspace, monkeypatch
):
    # Get the General channel
    channels = client.get(
        f"/workspaces/{workspace['id']}/channels",
        headers=auth_headers
    ).json()

    channel_id = channels[0]["id"]

    # Create a ready material in the test database
    db = next(
        main.app.dependency_overrides[get_db]()
    )

    user = db.query(models.User).filter(
        models.User.email == "test@example.com"
    ).first()

    material = models.Material(
        workspace_id=workspace["id"],
        channel_id=channel_id,
        uploader_id=user.id,
        filename="python_notes.pdf",
        file_path="test_python_notes.pdf",
        file_type="application/pdf",
        status="ready"
    )

    db.add(material)
    db.commit()
    db.refresh(material)

    material_id = material.id
    db.close()

    # Mock embedding generation
    monkeypatch.setattr(
        main,
        "generate_embeddings",
        lambda texts: [[0.1, 0.2, 0.3]]
    )

    # Mock vector search
    monkeypatch.setattr(
        main,
        "search_chunks",
        lambda **kwargs: {
            "documents": [
                "Python is a high-level programming language."
            ],
            "metadatas": [
                {
                    "material_id": material_id,
                    "page_number": 1,
                    "chunk_id": 0,
                    "filename": "python_notes.pdf"
                }
            ],
            "distances": [0.2]
        }
    )

    # Mock grounded Gemini response
    monkeypatch.setattr(
        main,
        "generate_grounded_answer",
        lambda question, retrieved_results: {
            "answer": "Python is a high-level programming language.",
            "grounded": True,
            "evidence_status": "sufficient",
            "sources": [
                {
                    "source_number": 1,
                    "filename": "python_notes.pdf",
                    "material_id": material_id,
                    "page_number": 1,
                    "chunk_id": 0,
                    "excerpt": (
                        "Python is a high-level programming language."
                    )
                }
            ]
        }
    )

    response = client.post(
        f"/workspaces/{workspace['id']}/ai/ask",
        json={
            "question": "What is Python?",
            "channel_id": channel_id
        },
        headers=auth_headers
    )

    assert response.status_code == 200

    data = response.json()

    assert data["grounded"] is True
    assert data["evidence_status"] == "sufficient"
    assert "Python" in data["answer"]
    assert len(data["sources"]) == 1
    assert data["sources"][0]["filename"] == "python_notes.pdf"


def test_get_messages_after_id(client, auth_headers, workspace):
    workspace_id = workspace["id"]

    first = client.post(
        f"/workspaces/{workspace_id}/messages",
        json={
            "content": "First message",
            "category": "academic"
        },
        headers=auth_headers
    )

    second = client.post(
        f"/workspaces/{workspace_id}/messages",
        json={
            "content": "Second message",
            "category": "academic"
        },
        headers=auth_headers
    )

    first_id = first.json()["data"]["id"]

    response = client.get(
        f"/workspaces/{workspace_id}/messages",
        params={"after_id": first_id},
        headers=auth_headers
    )

    assert response.status_code == 200
    assert len(response.json()) == 1
    assert response.json()[0]["content"] == "Second message"


def test_edit_message(client, auth_headers, workspace):
    workspace_id = workspace["id"]

    created = client.post(
        f"/workspaces/{workspace_id}/messages",
        json={
            "content": "Original message",
            "category": "academic"
        },
        headers=auth_headers
    )

    message_id = created.json()["data"]["id"]

    response = client.put(
        f"/workspaces/{workspace_id}/messages/{message_id}",
        json={"content": "Updated message"},
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["data"]["content"] == "Updated message"


def test_delete_message(client, auth_headers, workspace):
    workspace_id = workspace["id"]

    created = client.post(
        f"/workspaces/{workspace_id}/messages",
        json={
            "content": "Message to delete",
            "category": "academic"
        },
        headers=auth_headers
    )

    message_id = created.json()["data"]["id"]

    response = client.delete(
        f"/workspaces/{workspace_id}/messages/{message_id}",
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["message"] == "Message deleted successfully"


def test_message_reactions(client, auth_headers, workspace):
    workspace_id = workspace["id"]

    created = client.post(
        f"/workspaces/{workspace_id}/messages",
        json={
            "content": "Reaction test message",
            "category": "academic"
        },
        headers=auth_headers
    )

    message_id = created.json()["data"]["id"]

    response = client.post(
        f"/workspaces/{workspace_id}/messages/{message_id}/reactions",
        json={"reaction": "👍"},
        headers=auth_headers
    )

    assert response.status_code == 200

    reaction_id = response.json()["data"]["id"]

    duplicate = client.post(
        f"/workspaces/{workspace_id}/messages/{message_id}/reactions",
        json={"reaction": "👍"},
        headers=auth_headers
    )

    assert duplicate.status_code == 409

    deleted = client.delete(
        f"/workspaces/{workspace_id}/messages/{message_id}/reactions/{reaction_id}",
        headers=auth_headers
    )

    assert deleted.status_code == 200


def test_pin_unpin_message(client, auth_headers, workspace):
    workspace_id = workspace["id"]

    created = client.post(
        f"/workspaces/{workspace_id}/messages",
        json={
            "content": "Message to pin",
            "category": "academic"
        },
        headers=auth_headers
    )

    message_id = created.json()["data"]["id"]

    # Pin message
    pinned = client.put(
        f"/workspaces/{workspace_id}/messages/{message_id}/pin",
        headers=auth_headers
    )

    assert pinned.status_code == 200

    # Check pinned messages
    response = client.get(
        f"/workspaces/{workspace_id}/pinned-messages",
        headers=auth_headers
    )

    assert response.status_code == 200
    assert any(message["id"] == message_id for message in response.json())

    # Unpin message
    unpinned = client.delete(
        f"/workspaces/{workspace_id}/messages/{message_id}/pin",
        headers=auth_headers
    )

    assert unpinned.status_code == 200

    # Confirm no pinned messages remain
    response = client.get(
        f"/workspaces/{workspace_id}/pinned-messages",
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json() == []


def test_message_reply(client, auth_headers, workspace):
    workspace_id = workspace["id"]

    # Create original message
    original = client.post(
        f"/workspaces/{workspace_id}/messages",
        json={
            "content": "Original message",
            "category": "academic"
        },
        headers=auth_headers
    )

    original_id = original.json()["data"]["id"]

    # Create reply
    reply = client.post(
        f"/workspaces/{workspace_id}/messages",
        json={
            "content": "This is a reply",
            "category": "academic",
            "reply_to_message_id": original_id
        },
        headers=auth_headers
    )

    assert reply.status_code == 200
    assert reply.json()["data"]["reply_to_message_id"] == original_id
    assert reply.json()["data"]["content"] == "This is a reply"
def test_classify_academic_message(
    client, auth_headers, workspace, monkeypatch
):
    workspace_id = workspace["id"]

    # Create a channel
    channel_response = client.post(
        f"/workspaces/{workspace_id}/channels",
        json={"name": "Python"},
        headers=auth_headers
    )

    channel_id = channel_response.json()["id"]

    # Mock AI classification
    def fake_classify_message(content):
        return {
            "category": "academic",
            "reason": "The message asks an academic question.",
            "requires_confirmation": False
        }

    monkeypatch.setattr(
        main,
        "classify_message",
        fake_classify_message
    )

    # Call classification API
    response = client.post(
        f"/workspaces/{workspace_id}/messages/classify",
        json={
            "content": "How to calculate eigenvalues?",
            "channel_id": channel_id
        },
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["category"] == "academic"
    assert response.json()["requires_confirmation"] is False
def test_classify_social_message(
    client, auth_headers, workspace, monkeypatch
):
    workspace_id = workspace["id"]

    channel_response = client.post(
        f"/workspaces/{workspace_id}/channels",
        json={"name": "General"},
        headers=auth_headers
    )

    channel_id = channel_response.json()["id"]

    def fake_classify_message(content):
        return {
            "category": "social",
            "reason": "The message is casual conversation.",
            "requires_confirmation": False
        }

    monkeypatch.setattr(
        main,
        "classify_message",
        fake_classify_message
    )

    response = client.post(
        f"/workspaces/{workspace_id}/messages/classify",
        json={
            "content": "Hey bro, how are you?",
            "channel_id": channel_id
        },
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["category"] == "social"
    assert response.json()["requires_confirmation"] is False
def test_classify_ambiguous_message(
    client, auth_headers, workspace, monkeypatch
):
    workspace_id = workspace["id"]

    channel_response = client.post(
        f"/workspaces/{workspace_id}/channels",
        json={"name": "General"},
        headers=auth_headers
    )

    channel_id = channel_response.json()["id"]

    def fake_classify_message(content):
        return {
            "category": "ambiguous",
            "reason": "The message mixes casual and academic content.",
            "requires_confirmation": True
        }

    monkeypatch.setattr(
        main,
        "classify_message",
        fake_classify_message
    )

    response = client.post(
        f"/workspaces/{workspace_id}/messages/classify",
        json={
            "content": "Hey bro, help me with Python?",
            "channel_id": channel_id
        },
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["category"] == "ambiguous"
    assert response.json()["requires_confirmation"] is True
def test_classify_tanglish_message(
    client, auth_headers, workspace, monkeypatch
):
    workspace_id = workspace["id"]

    channel_response = client.post(
        f"/workspaces/{workspace_id}/channels",
        json={"name": "Python"},
        headers=auth_headers
    )

    channel_id = channel_response.json()["id"]

    def fake_classify_message(content):
        return {
            "category": "academic",
            "reason": "The student asks how to calculate eigenvalues.",
            "requires_confirmation": False
        }

    monkeypatch.setattr(
        main,
        "classify_message",
        fake_classify_message
    )

    response = client.post(
        f"/workspaces/{workspace_id}/messages/classify",
        json={
            "content": "Bro eigenvalue epdi calculate panrathu?",
            "channel_id": channel_id
        },
        headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["category"] == "academic"
def test_classify_empty_message(
    client, auth_headers, workspace, monkeypatch
):
    workspace_id = workspace["id"]

    channel_response = client.post(
        f"/workspaces/{workspace_id}/channels",
        json={"name": "Python"},
        headers=auth_headers
    )

    channel_id = channel_response.json()["id"]

    response = client.post(
        f"/workspaces/{workspace_id}/messages/classify",
        json={
            "content": "   ",
            "channel_id": channel_id
        },
        headers=auth_headers
    )

    assert response.status_code == 422
def test_classify_invalid_gemini_response(monkeypatch):
    from backend.ai_service import classification_service

    class FakeModels:
        def generate_content(self, model, contents):
            class FakeResponse:
                text = "not valid json"

            return FakeResponse()

    class FakeClient:
        models = FakeModels()

    monkeypatch.setattr(
        classification_service.gemini_service,
        "client",
        FakeClient()
    )

    with pytest.raises(
        ValueError,
        match="Invalid classification response"
    ):
        classification_service.classify_message(
            "Help me with calculus?"
        )
def test_classify_gemini_provider_failure(monkeypatch):
    from backend.ai_service import classification_service

    class FakeModels:
        def generate_content(self, model, contents):
            raise Exception("Provider timeout")

    class FakeClient:
        models = FakeModels()

    monkeypatch.setattr(
        classification_service.gemini_service,
        "client",
        FakeClient()
    )

    with pytest.raises(
        RuntimeError,
        match="Classification provider unavailable"
    ):
        classification_service.classify_message(
            "Help me with calculus?"
        )
