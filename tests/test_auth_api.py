import uuid

from fastapi.testclient import TestClient


def test_open_register_removed(client: TestClient) -> None:
    resp = client.post(
        "/api/auth/register",
        json={"username": "x", "password": "password1"},
    )
    assert resp.status_code in (404, 405)


def test_me_includes_upload_policy(
    client: TestClient, user_headers: dict[str, str]
) -> None:
    resp = client.get("/api/auth/me", headers=user_headers)
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["allow_uploads"] is True
    assert data["max_file_size_bytes"] >= 1024
    assert "text/plain" in data["effective_mime_types"]
    assert "hashed_password" not in data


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


def test_invite_absolute_expiry(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    from datetime import UTC, datetime, timedelta

    when = datetime.now(UTC) + timedelta(days=9)
    minted = client.post(
        "/api/admin/invites",
        headers=auth_headers,
        json={
            "role": "user",
            "expires_at": when.isoformat(),
        },
    )
    assert minted.status_code == 200, minted.text
    got = datetime.fromisoformat(minted.json()["expires_at"].replace("Z", "+00:00"))
    if got.tzinfo is None:
        got = got.replace(tzinfo=UTC)
    assert abs((got - when).total_seconds()) < 2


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
    assert minted.json()["status"] == "open"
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
    listed = client.get("/api/admin/invites", headers=auth_headers)
    assert listed.status_code == 200
    row = next(item for item in listed.json() if item["token"] == token)
    assert row["status"] == "used"
    assert row["used_by_username"] == username


def test_superuser_cannot_patch_developer(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    import asyncio

    from app.core.security import create_access_token
    from app.database.connection import async_session_factory
    from app.database.models.user import UserRole
    from app.schemas.user import UserCreate
    from app.services.auth_service import AuthService

    async def _dev() -> str:
        async with async_session_factory() as db:
            service = AuthService(db)
            user = await service.create_user(
                UserCreate(
                    username=f"god_{uuid.uuid4().hex[:8]}",
                    password="password1",
                    role=UserRole.DEVELOPER,
                )
            )
            await db.commit()
            return create_access_token(user.id), user.id

    _token, dev_id = asyncio.run(_dev())
    resp = client.patch(
        f"/api/admin/users/{dev_id}",
        headers=auth_headers,
        json={"password": "hijacked1", "role": "user"},
    )
    assert resp.status_code == 403


def test_disable_blocks_login_keeps_download(
    client: TestClient, auth_headers: dict[str, str], user_headers: dict[str, str]
) -> None:
    import io

    me = client.get("/api/auth/me", headers=user_headers)
    assert me.status_code == 200
    user_id = me.json()["id"]
    username = me.json()["username"]

    up = client.post(
        "/api/files",
        headers=user_headers,
        files={"file": ("keep.txt", io.BytesIO(b"stay"), "text/plain")},
    )
    assert up.status_code == 200, up.text
    token = up.json()["download_link"]["token"]

    off = client.patch(
        f"/api/admin/users/{user_id}",
        headers=auth_headers,
        json={"is_active": False},
    )
    assert off.status_code == 200
    assert off.json()["is_active"] is False

    login = client.post(
        "/api/auth/login", json={"username": username, "password": "testpass123"}
    )
    assert login.status_code == 401

    denied = client.post(
        "/api/files",
        headers=user_headers,
        files={"file": ("no.txt", io.BytesIO(b"no"), "text/plain")},
    )
    assert denied.status_code == 403

    dl = client.get(f"/files/{token}")
    assert dl.status_code == 200
    assert dl.content == b"stay"

    admin_me = client.get("/api/auth/me", headers=auth_headers).json()
    self_off = client.patch(
        f"/api/admin/users/{admin_me['id']}",
        headers=auth_headers,
        json={"is_active": False},
    )
    assert self_off.status_code == 400
