import asyncio
import os

import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("TESTING", "1")
os.environ.setdefault("TEST_DATABASE_URL", "sqlite+aiosqlite:///./test.db")
os.environ.setdefault("STORAGE_BACKEND", "local")

from app.core.security import create_access_token
from app.database.connection import async_engine, async_session_factory
from app.database.models import Base
from app.database.models.user import UserRole
from app.main import app
from app.schemas.user import UserCreate
from app.services.auth_service import AuthService


@pytest.fixture(scope="session", autouse=True)
def create_tables():
    async def _create():
        async with async_engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

    asyncio.run(_create())
    yield


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


async def _make_user(username: str, password: str, role: UserRole, **kwargs) -> str:
    async with async_session_factory() as db:
        service = AuthService(db)
        existing = await service.repo.get_by_username(username)
        if existing is None:
            user = await service.create_user(
                UserCreate(username=username, password=password, role=role, **kwargs)
            )
        else:
            user = existing
        await db.commit()
        return create_access_token(user.id)


@pytest.fixture
def auth_headers() -> dict[str, str]:
    token = asyncio.run(_make_user("testadmin", "testpass123", UserRole.SUPERUSER))
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def developer_headers() -> dict[str, str]:
    token = asyncio.run(_make_user("testdev", "testpass123", UserRole.DEVELOPER))
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def user_headers() -> dict[str, str]:
    import uuid

    token = asyncio.run(
        _make_user(
            f"lim_{uuid.uuid4().hex[:8]}",
            "testpass123",
            UserRole.USER,
            upload_quota_bytes=1024,
            upload_quota_count=2,
            allowed_mime_types="text/plain",
        )
    )
    return {"Authorization": f"Bearer {token}"}
