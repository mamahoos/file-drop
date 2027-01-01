import uuid

from fastapi.testclient import TestClient


def test_open_register_removed(client: TestClient) -> None:
    resp = client.post(
        "/api/auth/register",
        json={"username": "x", "password": "password1"},
    )
    assert resp.status_code in (404, 405)


def test_login_success(client: TestClient, auth_headers: dict[str, str]) -> None:
    resp = client.post(
        "/api/auth/login",
        json={"username": "testadmin", "password": "testpass123"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "access_token" in data
    assert data.get("token_type") == "bearer"


def test_login_invalid_credentials(client: TestClient) -> None:
    resp = client.post(
        "/api/auth/login",
        json={"username": "nonexistent", "password": "wrong"},
    )
    assert resp.status_code == 401


def test_invite_flow(client: TestClient, auth_headers: dict[str, str]) -> None:
    minted = client.post(
        "/api/admin/invites",
        headers=auth_headers,
        json={
            "role": "user",
            "upload_quota_bytes": 2048,
            "upload_quota_count": 3,
            "allowed_mime_types": "text/plain",
            "expires_hours": 24,
        },
    )
    assert minted.status_code == 200, minted.text
    token = minted.json()["token"]
    preview = client.get(f"/api/auth/invite/{token}")
    assert preview.status_code == 200
    assert preview.json()["valid"] is True

    username = f"u_{uuid.uuid4().hex[:8]}"
    accepted = client.post(
        "/api/auth/invite/accept",
        json={"token": token, "username": username, "password": "password1"},
    )
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["role"] == "user"

    again = client.post(
        "/api/auth/invite/accept",
        json={"token": token, "username": "otheruser1", "password": "password1"},
    )
    assert again.status_code == 400
