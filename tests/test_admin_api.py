import io

from fastapi.testclient import TestClient


def test_analytics_staff_only(
    client: TestClient, auth_headers: dict[str, str], user_headers: dict[str, str]
) -> None:
    anon = client.get("/api/admin/analytics")
    assert anon.status_code == 401

    denied = client.get("/api/admin/analytics", headers=user_headers)
    assert denied.status_code == 403

    minted = client.post(
        "/api/admin/invites",
        headers=auth_headers,
        json={
            "role": "user",
            "upload_quota_bytes": 4096,
            "upload_quota_count": 4,
            "allowed_mime_types": "text/plain",
            "expires_hours": 24,
        },
    )
    assert minted.status_code == 200, minted.text
    token = minted.json()["token"]
    import uuid

    username = f"fun_{uuid.uuid4().hex[:8]}"
    accepted = client.post(
        "/api/auth/invite/accept",
        json={"token": token, "username": username, "password": "password1"},
    )
    assert accepted.status_code == 200, accepted.text

    extra = client.post(
        "/api/admin/invites",
        headers=auth_headers,
        json={"role": "user", "expires_hours": 24},
    )
    assert extra.status_code == 200
    client.post(
        f"/api/admin/invites/{extra.json()['id']}/revoke",
        headers=auth_headers,
    )

    up = client.post(
        "/api/files",
        headers=user_headers,
        files={"file": ("ops.txt", io.BytesIO(b"ops-bytes"), "text/plain")},
    )
    assert up.status_code == 200, up.text
    file_token = up.json()["download_link"]["token"]
    got = client.get(f"/files/{file_token}")
    assert got.status_code == 200

    snap = client.get("/api/admin/analytics", headers=auth_headers)
    assert snap.status_code == 200, snap.text
    assert "no-store" in snap.headers.get("cache-control", "")
    data = snap.json()
    assert data["total_files"] >= 1
    assert data["total_downloads"] >= 1
    funnel = data["invite_funnel"]
    assert funnel["minted"] >= 2
    assert funnel["used"] >= 1
    assert funnel["revoked"] >= 1
    assert funnel["open"] >= 0
    usage = data["usage"]
    assert usage["users_active"] >= 1
    assert (
        usage["links"]["open"]
        + usage["links"]["revoked"]
        + usage["links"]["expired"]
        + usage["links"]["exhausted"]
        >= 1
    )
    assert data["usage"]["files"] >= 1
    uploads = data["series"]["uploads"]
    assert len(uploads) == 14
    assert uploads[-1]["files"] >= 1
    assert "day" in uploads[0]
    assert all(
        "token" not in row and "storage_path" not in row for row in data["top_files"]
    )

    spa = client.get("/ops")
    assert spa.status_code == 200
    assert "text/html" in spa.headers.get("content-type", "")

    csv_export = client.get(
        "/api/admin/analytics/export?format=csv", headers=auth_headers
    )
    assert csv_export.status_code == 200, csv_export.text
    assert "text/csv" in csv_export.headers.get("content-type", "")
    assert "section,key,value" in csv_export.text
    assert "token" not in csv_export.text.lower()
    denied_csv = client.get(
        "/api/admin/analytics/export?format=csv", headers=user_headers
    )
    assert denied_csv.status_code == 403


def test_abuse_staff_readonly(
    client: TestClient, auth_headers: dict[str, str], user_headers: dict[str, str]
) -> None:
    import asyncio

    from app.core.limits import BLOCK_KEY_PREFIX, BLOCK_SECONDS, DEFAULT_RATE_LIMIT
    from app.core.redis_client import get_redis

    assert client.get("/api/admin/abuse").status_code == 401
    assert client.get("/api/admin/abuse", headers=user_headers).status_code == 403

    async def _seed() -> None:
        redis = await get_redis()
        await redis.setex(f"{BLOCK_KEY_PREFIX}203.0.113.9", 90, "1")

    asyncio.run(_seed())
    try:
        snap = client.get("/api/admin/abuse", headers=auth_headers)
        assert snap.status_code == 200, snap.text
        assert "no-store" in snap.headers.get("cache-control", "")
        data = snap.json()
        assert data["read_only"] is True
        assert data["default_limit"] == DEFAULT_RATE_LIMIT
        assert data["block_seconds"] == BLOCK_SECONDS
        ips = [row["ip"] for row in data["redis_blocks"]]
        assert "203.0.113.9" in ips
        ttl = next(
            row["ttl_seconds"]
            for row in data["redis_blocks"]
            if row["ip"] == "203.0.113.9"
        )
        assert 0 < ttl <= 90
        assert "unblock" not in snap.text.lower()
    finally:

        async def _clear() -> None:
            redis = await get_redis()
            await redis.delete(f"{BLOCK_KEY_PREFIX}203.0.113.9")

        asyncio.run(_clear())


def test_audit_log_staff_readonly(
    client: TestClient, auth_headers: dict[str, str], user_headers: dict[str, str]
) -> None:
    assert client.get("/api/admin/audit").status_code == 401
    assert client.get("/api/admin/audit", headers=user_headers).status_code == 403

    fail = client.post(
        "/api/auth/login", json={"username": "nosuchuser", "password": "wrongpass1"}
    )
    assert fail.status_code == 401

    minted = client.post(
        "/api/admin/invites",
        headers=auth_headers,
        json={"role": "user", "expires_hours": 24},
    )
    assert minted.status_code == 200, minted.text
    invite_token = minted.json()["token"]

    log = client.get("/api/admin/audit", headers=auth_headers)
    assert log.status_code == 200, log.text
    assert "no-store" in log.headers.get("cache-control", "")
    rows = log.json()
    actions = [row["action"] for row in rows]
    assert "auth.login_fail" in actions
    assert "invite.mint" in actions
    blob = log.text
    assert invite_token not in blob
    assert "wrongpass1" not in blob
    assert all("token" not in (row.get("details") or "") for row in rows)

    csv = client.get("/api/admin/audit/export?format=csv", headers=auth_headers)
    assert csv.status_code == 200, csv.text
    assert "text/csv" in csv.headers.get("content-type", "")
    assert "attachment" in csv.headers.get("content-disposition", "")
    assert csv.text.splitlines()[0].startswith("id,action,")
    assert "invite.mint" in csv.text
    assert invite_token not in csv.text
    assert "wrongpass1" not in csv.text

    dumped = client.get("/api/admin/audit/export?format=json", headers=auth_headers)
    assert dumped.status_code == 200
    assert isinstance(dumped.json(), list)
    assert dumped.json()
    assert (
        client.get(
            "/api/admin/audit/export?format=xml", headers=auth_headers
        ).status_code
        == 400
    )
    assert (
        client.get(
            "/api/admin/audit/export?format=csv", headers=user_headers
        ).status_code
        == 403
    )


def test_list_audit_skip_limit_and_total(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    for _ in range(2):
        minted = client.post(
            "/api/admin/invites",
            json={"role": "user", "expires_hours": 24},
            headers=auth_headers,
        )
        assert minted.status_code == 200, minted.text

    page = client.get("/api/admin/audit?skip=0&limit=1", headers=auth_headers)
    assert page.status_code == 200
    assert len(page.json()) == 1
    assert int(page.headers["x-total-count"]) >= 2

    rest = client.get("/api/admin/audit?skip=1&limit=1", headers=auth_headers)
    assert rest.status_code == 200
    assert len(rest.json()) == 1
    assert rest.json()[0]["id"] != page.json()[0]["id"]


def test_people_and_invites_export(
    client: TestClient, auth_headers: dict[str, str], user_headers: dict[str, str]
) -> None:
    people = client.get("/api/admin/users/export?format=csv", headers=auth_headers)
    assert people.status_code == 200, people.text
    assert "text/csv" in people.headers.get("content-type", "")
    header = people.text.splitlines()[0]
    assert "username" in header
    assert "hashed_password" not in people.text
    assert "password" not in header
    assert "testadmin" in people.text
    assert (
        client.get(
            "/api/admin/users/export?format=csv", headers=user_headers
        ).status_code
        == 403
    )

    invites = client.get("/api/admin/invites/export?format=csv", headers=auth_headers)
    assert invites.status_code == 200, invites.text
    inv_header = invites.text.splitlines()[0]
    assert inv_header.startswith("id,role,status")
    assert ",token," not in f",{inv_header},"
    dumped = client.get("/api/admin/invites/export?format=json", headers=auth_headers)
    assert dumped.status_code == 200
    assert isinstance(dumped.json(), list)
    assert all("token" not in row for row in dumped.json())
    assert all("hashed_password" not in row for row in dumped.json())


def test_list_users_skip_limit_and_total(
    client: TestClient, auth_headers: dict[str, str], user_headers: dict[str, str]
) -> None:
    page = client.get("/api/admin/users?skip=0&limit=1", headers=auth_headers)
    assert page.status_code == 200
    assert len(page.json()) == 1
    assert int(page.headers["x-total-count"]) >= 2

    rest = client.get("/api/admin/users?skip=1&limit=1", headers=auth_headers)
    assert rest.status_code == 200
    assert len(rest.json()) == 1
    assert rest.json()[0]["id"] != page.json()[0]["id"]


def test_list_invites_skip_limit_and_total(
    client: TestClient, auth_headers: dict[str, str]
) -> None:
    for _ in range(2):
        minted = client.post(
            "/api/admin/invites",
            json={"role": "user"},
            headers=auth_headers,
        )
        assert minted.status_code == 200, minted.text

    page = client.get("/api/admin/invites?skip=0&limit=1", headers=auth_headers)
    assert page.status_code == 200
    assert len(page.json()) == 1
    assert int(page.headers["x-total-count"]) >= 2

    rest = client.get("/api/admin/invites?skip=1&limit=1", headers=auth_headers)
    assert rest.status_code == 200
    assert len(rest.json()) == 1
    assert rest.json()[0]["id"] != page.json()[0]["id"]
