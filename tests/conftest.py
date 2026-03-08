# ==========================================
#  PYTEST CONFIGURATION
# ==========================================

import os

import pytest
from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient

# Set test env before any app imports
os.environ.setdefault("TESTING", "1")
os.environ.setdefault(
    "TEST_DATABASE_URL",
    "sqlite+aiosqlite:///./test.db",
)

from app.database.connection import async_engine
from app.database.models import Base
from app.main import app


@pytest.fixture(scope="session", autouse=True)
def create_tables():
    """Create tables before any test runs."""
    import asyncio

    async def _create():
        async with async_engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)

    asyncio.run(_create())

    yield


@pytest.fixture
def client() -> TestClient:
    """Synchronous test client with TESTING mode."""
    return TestClient(app)


@pytest.fixture
async def async_client() -> AsyncClient:
    """Async test client."""
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
    ) as ac:
        yield ac


@pytest.fixture
def auth_headers(client: TestClient) -> dict[str, str]:
    """Get auth headers for a registered superuser. Creates user if needed."""
    # Register superuser
    resp = client.post(
        "/api/auth/register",
        json={
            "username": "testadmin",
            "password": "testpass123",
            "role": "superuser",
        },
    )
    if resp.status_code == 400 and "already exists" in str(resp.json().get("detail", "")):
        # User exists, login instead
        resp = client.post(
            "/api/auth/login",
            json={"username": "testadmin", "password": "testpass123"},
        )
    else:
        # New user - need to login to get token
        resp = client.post(
            "/api/auth/login",
            json={"username": "testadmin", "password": "testpass123"},
        )
    assert resp.status_code == 200, resp.text
    token = resp.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}
