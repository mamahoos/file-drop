# ==========================================
#  ADMIN ROUTER
# ==========================================

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import get_current_developer, get_current_superuser, get_db
from app.database.models.user import User
from app.schemas.admin import SettingUpdate
from app.schemas.user import UserCreate, UserResponse
from app.services.admin_service import AdminService
from app.services.auth_service import AuthService

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/analytics")
async def get_analytics(
    current_user: User = Depends(get_current_superuser),
    db: AsyncSession = Depends(get_db),
) -> dict:
    """Get real-time analytics (superuser+)."""
    service = AdminService(db)
    return await service.get_analytics()


@router.get("/settings/{key}")
async def get_setting(
    key: str,
    current_user: User = Depends(get_current_developer),
    db: AsyncSession = Depends(get_db),
):
    """Get setting by key (developer only)."""
    service = AdminService(db)
    setting = await service.get_setting(key)
    if setting is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND)
    return {"key": setting.key, "value": setting.value}


@router.put("/settings/{key}")
async def set_setting(
    key: str,
    data: SettingUpdate,
    current_user: User = Depends(get_current_developer),
    db: AsyncSession = Depends(get_db),
):
    """Set setting (developer only)."""
    service = AdminService(db)
    setting = await service.set_setting(key, data.value, data.description)
    return {"key": setting.key, "value": setting.value}


@router.post("/users", response_model=UserResponse)
async def create_user(
    data: UserCreate,
    current_user: User = Depends(get_current_superuser),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    """Create user (superuser+)."""
    from app.repositories.user import UserRepository

    repo = UserRepository(db)
    if await repo.get_by_username(data.username):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username already exists",
        )
    service = AuthService(db)
    user = await service.create_user(data)
    return service.to_response(user)
