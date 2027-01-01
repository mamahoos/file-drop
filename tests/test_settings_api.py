import io
import uuid

from fastapi.testclient import TestClient


def test_mime_settings_developer_only(
    client: TestClient,
    auth_headers: dict[str, str],
    developer_headers: dict[str, str],
    user_headers: dict[str, str],
) -> None:
    assert client.get("/api/admin/settings").status_code == 401
    assert client.get("/api/admin/settings", headers=user_headers).status_code == 403
    assert client.get("/api/admin/settings", headers=auth_headers).status_code == 403

    listed = client.get("/api/admin/settings", headers=developer_headers)
    assert listed.status_code == 200, listed.text
    assert "mime_allowlist" in listed.json()

    bad = client.put(
        "/api/admin/settings/mime_allowlist",
        headers=developer_headers,
        json={"value": "not-a-mime"},
    )
    assert bad.status_code == 400

    unknown = client.put(
        "/api/admin/settings/secret_key",
        headers=developer_headers,
        json={"value": "nope"},
    )
    assert unknown.status_code == 400

    saved = client.put(
        "/api/admin/settings/mime_allowlist",
        headers=developer_headers,
        json={"value": "image/png, IMAGE/PNG, text/plain"},
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["value"] == "image/png,text/plain"

    denied = client.put(
        "/api/admin/settings/mime_allowlist",
        headers=auth_headers,
        json={"value": "text/plain"},
    )
    assert denied.status_code == 403


def test_global_mime_fail_closed(
    client: TestClient, developer_headers: dict[str, str], auth_headers: dict[str, str]
) -> None:
    saved = client.put(
        "/api/admin/settings/mime_allowlist",
        headers=developer_headers,
        json={"value": "image/png"},
    )
    assert saved.status_code == 200, saved.text

    minted = client.post(
        "/api/admin/invites",
        headers=auth_headers,
        json={"role": "user", "expires_hours": 24},
    )
    assert minted.status_code == 200, minted.text
    username = f"mime_{uuid.uuid4().hex[:8]}"
    accepted = client.post(
        "/api/auth/invite/accept",
        json={
            "token": minted.json()["token"],
            "username": username,
            "password": "password1",
        },
    )
    assert accepted.status_code == 200, accepted.text
    login = client.post(
        "/api/auth/login", json={"username": username, "password": "password1"}
    )
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200, me.text
    assert me.json()["effective_mime_types"] == "image/png"

    blocked = client.post(
        "/api/files",
        headers=headers,
        files={"file": ("a.txt", io.BytesIO(b"hello"), "text/plain")},
    )
    assert blocked.status_code == 400

    png = client.post(
        "/api/files",
        headers=headers,
        files={"file": ("a.png", io.BytesIO(b"\x89PNG\r\n\x1a\n"), "image/png")},
    )
    assert png.status_code == 200, png.text

    spa = client.get("/settings")
    assert spa.status_code == 200
    assert "text/html" in spa.headers.get("content-type", "")


def test_upload_gate_settings(
    client: TestClient, developer_headers: dict[str, str]
) -> None:
    listed = client.get("/api/admin/settings", headers=developer_headers)
    assert listed.status_code == 200
    body = listed.json()
    assert "allow_uploads" in body
    assert "max_file_size_bytes" in body

    too_big_cap = client.put(
        "/api/admin/settings/max_file_size_bytes",
        headers=developer_headers,
        json={"value": "10"},
    )
    assert too_big_cap.status_code == 400

    cap = client.put(
        "/api/admin/settings/max_file_size_bytes",
        headers=developer_headers,
        json={"value": "2048"},
    )
    assert cap.status_code == 200, cap.text
    over = client.post(
        "/api/files",
        headers=developer_headers,
        files={"file": ("big.txt", io.BytesIO(b"x" * 3000), "text/plain")},
    )
    assert over.status_code == 400

    off = client.put(
        "/api/admin/settings/allow_uploads",
        headers=developer_headers,
        json={"value": "false"},
    )
    assert off.status_code == 200
    me = client.get("/api/auth/me", headers=developer_headers)
    assert me.status_code == 200
    assert me.json()["allow_uploads"] is False
    stopped = client.post(
        "/api/files",
        headers=developer_headers,
        files={"file": ("a.txt", io.BytesIO(b"hi"), "text/plain")},
    )
    assert stopped.status_code == 403

    client.put(
        "/api/admin/settings/allow_uploads",
        headers=developer_headers,
        json={"value": "true"},
    )
    client.put(
        "/api/admin/settings/max_file_size_bytes",
        headers=developer_headers,
        json={"value": "104857600"},
    )
