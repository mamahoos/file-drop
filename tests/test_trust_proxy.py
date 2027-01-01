import asyncio

from fastapi.testclient import TestClient

from app.config import AppConfig
from app.core.redis_client import get_redis


def test_spoofed_xff_ignored_when_trust_proxy_off(
    client: TestClient, monkeypatch
) -> None:
    monkeypatch.setattr(AppConfig, "trust_proxy", False)

    async def _block() -> None:
        redis = await get_redis()
        await redis.setex("blocked_ip:203.0.113.77", 60, "1")

    asyncio.run(_block())
    try:
        resp = client.get("/", headers={"X-Forwarded-For": "203.0.113.77"})
        assert resp.status_code == 200
        assert "text/html" in resp.headers.get("content-type", "")
    finally:

        async def _clear() -> None:
            redis = await get_redis()
            await redis.delete("blocked_ip:203.0.113.77")

        asyncio.run(_clear())


def test_spoofed_xff_honored_when_trust_proxy_on(
    client: TestClient, monkeypatch
) -> None:
    monkeypatch.setattr(AppConfig, "trust_proxy", True)

    async def _block() -> None:
        redis = await get_redis()
        await redis.setex("blocked_ip:203.0.113.88", 60, "1")

    asyncio.run(_block())
    try:
        resp = client.get("/", headers={"X-Forwarded-For": "203.0.113.88"})
        assert resp.status_code == 403
        assert "IP blocked" in resp.text
    finally:

        async def _clear() -> None:
            redis = await get_redis()
            await redis.delete("blocked_ip:203.0.113.88")

        asyncio.run(_clear())
