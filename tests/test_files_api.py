# ==========================================
#  TESTS: FILES API
# ==========================================

import io

import pytest
from fastapi.testclient import TestClient


def test_home_returns_html(client: TestClient) -> None:
    """Home page returns HTML."""
    resp = client.get("/")
    assert resp.status_code == 200
    assert "text/html" in resp.headers.get("content-type", "")
    assert "Secure File Upload" in resp.text or "upload" in resp.text.lower()


def test_upload_requires_auth(client: TestClient) -> None:
    """Upload without auth returns 401."""
    resp = client.post(
        "/upload",
        files={"file": ("test.txt", io.BytesIO(b"hello"), "text/plain")},
    )
    assert resp.status_code == 401


def test_upload_with_auth(
    client: TestClient,
    auth_headers: dict[str, str],
) -> None:
    """Upload with valid auth succeeds (or 403 if uploads disabled)."""
    resp = client.post(
        "/upload",
        headers=auth_headers,
        files={"file": ("test.txt", io.BytesIO(b"hello world"), "text/plain")},
    )
    # 200 = success, 403 = uploads disabled or permission denied
    assert resp.status_code in (200, 403)
    if resp.status_code == 200:
        assert "download" in resp.text.lower() or "success" in resp.text.lower()


def test_download_invalid_token(client: TestClient) -> None:
    """Download with invalid token returns 404."""
    resp = client.get("/files/invalid-token-xyz")
    assert resp.status_code == 404
