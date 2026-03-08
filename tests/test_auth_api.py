# ==========================================
#  TESTS: AUTH API
# ==========================================

import pytest
from fastapi.testclient import TestClient


def test_register_user(client: TestClient) -> None:
    """User registration succeeds."""
    import uuid

    username = f"user_{uuid.uuid4().hex[:8]}"
    resp = client.post(
        "/api/auth/register",
        json={
            "username": username,
            "password": "securepass",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["username"] == username
    assert "id" in data
    assert "hashed_password" not in str(data)


def test_register_duplicate_username(client: TestClient) -> None:
    """Duplicate username returns 400."""
    client.post(
        "/api/auth/register",
        json={"username": "dup", "password": "p"},
    )
    resp = client.post(
        "/api/auth/register",
        json={"username": "dup", "password": "p"},
    )
    assert resp.status_code == 400


def test_login_success(client: TestClient) -> None:
    """Login returns token for valid credentials."""
    client.post(
        "/api/auth/register",
        json={"username": "logintest", "password": "mypass"},
    )
    resp = client.post(
        "/api/auth/login",
        json={"username": "logintest", "password": "mypass"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "access_token" in data
    assert data.get("token_type") == "bearer"


def test_login_invalid_credentials(client: TestClient) -> None:
    """Login returns 401 for invalid credentials."""
    resp = client.post(
        "/api/auth/login",
        json={"username": "nonexistent", "password": "wrong"},
    )
    assert resp.status_code == 401


def test_login_wrong_password(client: TestClient) -> None:
    """Login returns 401 for wrong password."""
    client.post(
        "/api/auth/register",
        json={"username": "u", "password": "correct"},
    )
    resp = client.post(
        "/api/auth/login",
        json={"username": "u", "password": "wrong"},
    )
    assert resp.status_code == 401
