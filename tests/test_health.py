from fastapi.testclient import TestClient


def test_healthz_ok(client: TestClient) -> None:
    resp = client.get("/healthz")
    assert resp.status_code == 200
    assert "no-store" in resp.headers.get("cache-control", "")
    data = resp.json()
    assert data["status"] == "ok"
    assert data["redis"]["ok"] is True
    assert data["storage"]["ok"] is True
    assert data["storage"]["backend"] == "local"
    blob = str(data).lower()
    assert "password" not in blob
    assert "secret" not in blob
    assert "endpoint" not in blob


def test_healthz_includes_garage_disk_without_hosts(
    client: TestClient, monkeypatch
) -> None:
    from app.services import health as health_mod

    monkeypatch.setattr(
        health_mod,
        "fetch_disk",
        lambda: {
            "ok": True,
            "used_bytes": 27,
            "assigned_bytes": 1_000_000_000,
            "hostname": "garage-1",
        },
    )
    resp = client.get("/healthz")
    assert resp.status_code == 200
    storage = resp.json()["storage"]
    assert storage["used_bytes"] == 27
    assert storage["assigned_bytes"] == 1_000_000_000
    blob = str(resp.json()).lower()
    assert "hostname" not in blob
    assert "garage-1" not in blob


def test_healthz_storage_down(client: TestClient, monkeypatch) -> None:
    from app.services import health as health_mod

    class Down:
        def backend_name(self) -> str:
            return "s3"

        def ping(self) -> None:
            raise RuntimeError("garage refused")

    monkeypatch.setattr(health_mod, "get_storage", lambda: Down())
    resp = client.get("/healthz")
    assert resp.status_code == 503
    data = resp.json()
    assert data["status"] == "degraded"
    assert data["storage"]["ok"] is False
    assert data["storage"]["backend"] == "s3"
    assert data["redis"]["ok"] is True
    assert "garage refused" not in resp.text


def test_healthz_skips_ip_block(client: TestClient) -> None:
    import asyncio

    from app.core.redis_client import get_redis

    async def _block() -> None:
        redis = await get_redis()
        await redis.setex("blocked_ip:testclient", 60, "1")

    asyncio.run(_block())
    try:
        blocked = client.get("/")
        assert blocked.status_code == 403
        health = client.get("/healthz")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"
    finally:

        async def _clear() -> None:
            redis = await get_redis()
            await redis.delete("blocked_ip:testclient")

        asyncio.run(_clear())
