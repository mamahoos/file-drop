# ==========================================
#  REDIS CLIENT
# ==========================================

from collections.abc import AsyncGenerator

import redis.asyncio as redis

from app.config import RedisConfig

_redis_client: redis.Redis | None = None


async def get_redis() -> redis.Redis:
    """Get Redis client (singleton)."""
    global _redis_client
    if _redis_client is None:
        _redis_client = redis.from_url(
            RedisConfig.url,
            encoding="utf-8",
            decode_responses=True,
        )
    return _redis_client


async def close_redis() -> None:
    """Close Redis connection."""
    global _redis_client
    if _redis_client is not None:
        await _redis_client.close()
        _redis_client = None


async def redis_dependency() -> AsyncGenerator[redis.Redis, None]:
    """Dependency for Redis client."""
    yield await get_redis()
