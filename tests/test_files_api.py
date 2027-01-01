import io

from fastapi.testclient import TestClient


def test_home_returns_html(client: TestClient) -> None:
    resp = client.get("/")
    assert resp.status_code == 200
    assert "text/html" in resp.headers.get("content-type", "")
    assert "FUS" in resp.text


def test_upload_requires_auth(client: TestClient) -> None:
    resp = client.post(
        "/api/files",
        files={"file": ("test.txt", io.BytesIO(b"hello"), "text/plain")},
    )
    assert resp.status_code == 401


def test_upload_with_auth(client: TestClient, auth_headers: dict[str, str]) -> None:
    resp = client.post(
        "/api/files",
        headers=auth_headers,
        files={"file": ("test.txt", io.BytesIO(b"hello world"), "text/plain")},
    )
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert "download_link" in data
    token = data["download_link"]["token"]
    dl = client.get(f"/files/{token}")
    assert dl.status_code == 200
    assert dl.content == b"hello world"


def test_own_files_and_quota(client: TestClient, user_headers: dict[str, str], auth_headers: dict[str, str]) -> None:
    small = client.post(
        "/api/files",
        headers=user_headers,
        files={"file": ("a.txt", io.BytesIO(b"abc"), "text/plain")},
    )
    assert small.status_code == 200, small.text
    file_id = small.json()["file"]["id"]

    listed = client.get("/api/files", headers=user_headers)
    assert listed.status_code == 200
    assert any(item["id"] == file_id for item in listed.json())

    staff_file = client.post(
        "/api/files",
        headers=auth_headers,
        files={"file": ("secret.txt", io.BytesIO(b"nope"), "text/plain")},
    )
    assert staff_file.status_code == 200
    secret_id = staff_file.json()["file"]["id"]
    assert all(item["id"] != secret_id for item in client.get("/api/files", headers=user_headers).json())

    gone = client.delete(f"/api/files/{secret_id}", headers=user_headers)
    assert gone.status_code == 404

    too_big = client.post(
        "/api/files",
        headers=user_headers,
        files={"file": ("b.txt", io.BytesIO(b"x" * 2000), "text/plain")},
    )
    assert too_big.status_code == 400

    bad_type = client.post(
        "/api/files",
        headers=user_headers,
        files={"file": ("x.bin", io.BytesIO(b"abc"), "application/octet-stream")},
    )
    assert bad_type.status_code == 400


def test_download_invalid_token(client: TestClient) -> None:
    resp = client.get("/files/invalid-token-xyz")
    assert resp.status_code == 404


def test_link_password(client: TestClient, auth_headers: dict[str, str]) -> None:
    up = client.post(
        "/api/files",
        headers=auth_headers,
        data={"link_password": "s3cret12"},
        files={"file": ("p.txt", io.BytesIO(b"hid"), "text/plain")},
    )
    assert up.status_code == 200, up.text
    token = up.json()["download_link"]["token"]
    denied = client.get(f"/files/{token}")
    assert denied.status_code in (401, 200)
    if denied.status_code == 200:
        assert b"Unlock" in denied.content or b"password" in denied.content.lower()
    ok = client.post(f"/files/{token}", data={"password": "s3cret12"})
    assert ok.status_code == 200
    assert ok.content == b"hid"
