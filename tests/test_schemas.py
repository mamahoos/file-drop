# ==========================================
#  TESTS: PYDANTIC SCHEMAS
# ==========================================

import pytest
from pydantic import ValidationError

from app.database.models.user import UserRole
from app.schemas.user import LoginRequest, UserCreate, UserResponse


def test_login_request_valid() -> None:
    """LoginRequest accepts valid data."""
    data = LoginRequest(username="user", password="pass")
    assert data.username == "user"
    assert data.password == "pass"


def test_user_create_valid() -> None:
    """UserCreate accepts valid data."""
    data = UserCreate(
        username="newuser",
        password="secret12",
        email="a@b.com",
        role=UserRole.USER,
    )
    assert data.username == "newuser"
    assert data.role == UserRole.USER


def test_user_create_minimal() -> None:
    """UserCreate works with minimal fields."""
    data = UserCreate(username="u", password="password1")
    assert data.email is None
    assert data.role == UserRole.USER


def test_user_response_from_attributes() -> None:
    """UserResponse can be created from model attributes."""

    class FakeUser:
        id = 1
        username = "test"
        email = "t@t.com"
        role = UserRole.SUPERUSER
        is_active = True
        upload_quota_bytes = 1000
        upload_quota_count = 5
        uploaded_bytes = 0
        upload_count = 0
        allowed_mime_types = "text/plain"

    resp = UserResponse.model_validate(FakeUser())
    assert resp.id == 1
    assert resp.username == "test"
    assert resp.role == UserRole.SUPERUSER
