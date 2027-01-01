import io

from fastapi.testclient import TestClient


def test_home_returns_html(client: TestClient) -> None:
    resp = client.get("/")
    assert resp.status_code == 200
    assert "text/html" in resp.headers.get("content-type", "")
    assert "FUS" in resp.text
    assert "no-store" in resp.headers.get("cache-control", "")


def test_static_assets_are_cdn_cacheable(client: TestClient) -> None:
    js = client.get("/static/js/app.js")
    assert js.status_code == 200
    cache = js.headers.get("cache-control", "")
    assert "public" in cache
    assert "max-age=86400" in cache
    assert "stale-while-revalidate=604800" in cache
    css = client.get("/static/css/theme.css")
    assert css.status_code == 200
    assert "max-age=86400" in css.headers.get("cache-control", "")
    png = client.get("/static/og.png")
    assert png.status_code == 200
    assert "max-age=86400" in png.headers.get("cache-control", "")


def test_drop_script_has_progress_and_drop_errors(client: TestClient) -> None:
    js = client.get("/static/js/app.js")
    assert js.status_code == 200
    text = js.text
    assert "XMLHttpRequest" in text
    assert "xhr.upload.onprogress" in text
    assert "paintUploadProgress" in text
    assert "Folders are not accepted" in text
    assert "One file at a time" in text
    assert "Empty files are not stored" in text
    assert "ev.loaded" in text
    assert "fmtBytes(loaded)" in text
    assert "block-caret" in text
    assert "datetime-local" in text
    assert "isoFromLocal(raw.expires_at)" in text
    assert "memoryToken" in text
    assert "data-logout" in text
    assert "escapeHtml(error)" in text
    assert "escapeHtml(state.me.username)" in text
    assert 'role="alert"' in text
    assert 'tabindex="-1"' in text
    assert 'autocomplete="new-password"' in text
    assert "paintAuth(" in text
    assert "alertEl.focus()" in text
    assert "Uploads are currently disabled" in text
    assert "fail closed" in text
    assert "uploader_username" in text
    assert "data-more" in text
    assert "LIST_PAGE" in text
    assert "x-total-count" in text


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


def test_own_files_and_quota(
    client: TestClient, user_headers: dict[str, str], auth_headers: dict[str, str]
) -> None:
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
    assert staff_file.json()["file"].get("uploader_username")
    assert all(
        item["id"] != secret_id
        for item in client.get("/api/files", headers=user_headers).json()
    )
    everyone = client.get("/api/files?all=1", headers=auth_headers)
    assert everyone.status_code == 200
    row = next(item for item in everyone.json() if item["id"] == file_id)
    assert row["uploader_username"]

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
        files={
            "file": ("x.bin", io.BytesIO(b"\x00\x01\x02"), "application/octet-stream")
        },
    )
    assert bad_type.status_code == 400

    spoof = client.post(
        "/api/files",
        headers=user_headers,
        files={
            "file": ("evil.txt", io.BytesIO(b"\x89PNG\r\n\x1a\nIHDR"), "text/plain")
        },
    )
    assert spoof.status_code == 400


def test_download_range_and_json_password(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    payload = b"0123456789abcdef"
    up = client.post(
        "/api/files",
        headers=auth_headers,
        data={"max_downloads": "1", "link_password": "s3cret12"},
        files={"file": ("range.bin", io.BytesIO(payload), "application/octet-stream")},
    )
    assert up.status_code == 200, up.text
    token = up.json()["download_link"]["token"]

    denied = client.post(f"/files/{token}", json={"password": "nope"})
    assert denied.status_code == 401

    first = client.post(
        f"/files/{token}",
        json={"password": "s3cret12"},
        headers={"Range": "bytes=0-4"},
    )
    assert first.status_code == 206, first.text
    assert first.content == b"01234"
    assert first.headers.get("content-range") == "bytes 0-4/16"
    assert first.headers.get("accept-ranges") == "bytes"

    rest = client.post(
        f"/files/{token}",
        json={"password": "s3cret12"},
        headers={"Range": "bytes=5-15"},
    )
    assert rest.status_code == 206, rest.text
    assert rest.content == payload[5:]

    again = client.post(f"/files/{token}", json={"password": "s3cret12"})
    assert again.status_code == 404


def test_unsatisfiable_range_is_416(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    payload = b"0123456789abcdef"
    up = client.post(
        "/api/files",
        headers=auth_headers,
        files={"file": ("range.bin", io.BytesIO(payload), "application/octet-stream")},
    )
    assert up.status_code == 200, up.text
    token = up.json()["download_link"]["token"]

    bad = client.get(f"/files/{token}", headers={"Range": "bytes=99-120"})
    assert bad.status_code == 416
    assert bad.headers.get("content-range") == "bytes */16"
    assert bad.headers.get("accept-ranges") == "bytes"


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


def test_extra_link_and_revoke(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    import io
    from datetime import UTC, datetime, timedelta

    up = client.post(
        "/api/files",
        headers=auth_headers,
        files={"file": ("extra.txt", io.BytesIO(b"two"), "text/plain")},
    )
    assert up.status_code == 200, up.text
    file_id = up.json()["file"]["id"]
    minted = client.post(
        f"/api/files/{file_id}/links",
        headers=auth_headers,
        json={
            "expires_at": (datetime.now(UTC) + timedelta(hours=1)).isoformat(),
            "max_downloads": 2,
            "link_password": None,
        },
    )
    assert minted.status_code == 200, minted.text
    token = minted.json()["token"]
    assert minted.json()["has_password"] is False
    listed = client.get(f"/api/files/{file_id}/links", headers=auth_headers)
    assert listed.status_code == 200
    assert any(item["token"] == token for item in listed.json())
    got = client.get(f"/files/{token}")
    assert got.status_code == 200
    assert got.content == b"two"
    link_id = minted.json()["id"]
    revoked = client.post(f"/api/links/{link_id}/revoke", headers=auth_headers)
    assert revoked.status_code == 204
    gone = client.get(f"/files/{token}")
    assert gone.status_code == 404


def test_unlock_gate_and_cache_headers(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    import io

    payload = b"SHARE_PAYLOAD_9f3c_not_for_html"
    open_up = client.post(
        "/api/files",
        headers=auth_headers,
        files={"file": ("open.txt", io.BytesIO(payload), "text/plain")},
    )
    assert open_up.status_code == 200, open_up.text
    open_token = open_up.json()["download_link"]["token"]
    gate = client.get(f"/d/{open_token}")
    assert gate.status_code == 200
    assert "text/html" in gate.headers.get("content-type", "")
    assert "Unlock" in gate.text or "Ready" in gate.text
    assert "no-store" in gate.headers.get("cache-control", "")
    assert "noindex" in gate.headers.get("x-robots-tag", "")
    assert 'property="og:title"' in gate.text
    assert "open.txt" in gate.text
    assert "/static/og.png" in gate.text
    assert "file bytes are not embedded" in gate.text.lower()
    assert payload.decode() not in gate.text
    card = client.get("/static/og.png")
    assert card.status_code == 200
    assert card.content[:8] == b"\x89PNG\r\n\x1a\n"
    body = client.get(f"/files/{open_token}")
    assert body.status_code == 200
    assert body.content == payload
    assert "s-maxage=300" in body.headers.get("cache-control", "")
    assert body.headers.get("accept-ranges") == "bytes"

    capped = client.post(
        "/api/files",
        headers=auth_headers,
        data={"max_downloads": "2", "link_password": "s3cret12"},
        files={"file": ("cap.txt", io.BytesIO(b"cap"), "text/plain")},
    )
    assert capped.status_code == 200, capped.text
    cap_token = capped.json()["download_link"]["token"]
    locked = client.get(f"/d/{cap_token}")
    assert locked.status_code == 200
    assert "Unlock file" in locked.text
    assert "password required on origin" in locked.text
    assert "s3cret12" not in locked.text
    assert "no-store" in locked.headers.get("cache-control", "")
    fetched = client.post(
        f"/files/{cap_token}",
        data={"password": "s3cret12"},
        headers={"Accept": "application/octet-stream"},
    )
    assert fetched.status_code == 200
    assert "no-store" in fetched.headers.get("cache-control", "")

    missing = client.get("/d/not-a-real-token", headers={"Accept": "text/html"})
    assert missing.status_code == 404
    assert "Link not found" in missing.text


def test_list_files_skip_limit_and_total(
    client: TestClient, user_headers: dict[str, str]
) -> None:
    first = client.post(
        "/api/files",
        headers=user_headers,
        files={"file": ("p1.txt", io.BytesIO(b"one"), "text/plain")},
    )
    second = client.post(
        "/api/files",
        headers=user_headers,
        files={"file": ("p2.txt", io.BytesIO(b"two"), "text/plain")},
    )
    assert first.status_code == 200, first.text
    assert second.status_code == 200, second.text

    page = client.get("/api/files?skip=0&limit=1", headers=user_headers)
    assert page.status_code == 200
    assert len(page.json()) == 1
    assert int(page.headers["x-total-count"]) >= 2

    rest = client.get("/api/files?skip=1&limit=1", headers=user_headers)
    assert rest.status_code == 200
    assert len(rest.json()) == 1
    assert rest.json()[0]["id"] != page.json()[0]["id"]
