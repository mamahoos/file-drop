# ==========================================
#  DATABASE CONNECTION
# ==========================================

import os
from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.config import PostgresConfig

_TEST_DATABASE_URL = os.getenv("TEST_DATABASE_URL", "sqlite+aiosqlite:///:memory:")
_USE_TEST_DB = os.getenv("TESTING", "").lower() in ("1", "true", "yes")

_dsn = _TEST_DATABASE_URL if _USE_TEST_DB else PostgresConfig.dsn
_engine_kwargs: dict = {
    "echo": False,
    "pool_pre_ping": not _USE_TEST_DB,
}
if not _USE_TEST_DB:
    _engine_kwargs["pool_size"] = 10
    _engine_kwargs["max_overflow"] = 20
async_engine = create_async_engine(_dsn, **_engine_kwargs)

async_session_factory = async_sessionmaker(
    bind=async_engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
    autocommit=False,
)


async def init_async_engine() -> None:
    """Verify database connectivity. Schema is managed by Alembic migrations."""
    from sqlalchemy import text

    from app.config.base import is_testing
    from app.database.models import Base

    async with async_engine.begin() as conn:
        if is_testing():
            await conn.run_sync(Base.metadata.create_all)
        else:
            await conn.execute(text("SELECT 1"))


async def get_async_session() -> AsyncGenerator[AsyncSession, None]:
    """Dependency for getting async database session."""
    async with async_session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()
