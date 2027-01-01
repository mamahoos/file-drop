from __future__ import annotations

import asyncio
import time

from app.core.redis_client import get_redis
from app.services.storage import get_storage


def _ms_since(start: float) -> float:
    return round((time.perf_counter() - start) * 1000, 1)


async def _redis_probe() -> dict:
    start = time.perf_counter()
    try:
        client = await get_redis()
        pong = await asyncio.wait_for(client.ping(), timeout=2)
        return {"ok": bool(pong), "latency_ms": _ms_since(start)}
    except Exception:
        return {"ok": False, "latency_ms": _ms_since(start)}


async def _storage_probe() -> dict:
    start = time.perf_counter()
    storage = get_storage()
    backend = storage.backend_name()
    try:
        await asyncio.wait_for(asyncio.to_thread(storage.ping), timeout=3)
        return {"ok": True, "backend": backend, "latency_ms": _ms_since(start)}
    except Exception:
        return {"ok": False, "backend": backend, "latency_ms": _ms_since(start)}


async def snapshot() -> dict:
    redis_info, storage_info = await asyncio.gather(_redis_probe(), _storage_probe())
    ok = bool(redis_info.get("ok") and storage_info.get("ok"))
    return {
        "status": "ok" if ok else "degraded",
        "redis": redis_info,
        "storage": storage_info,
    }
