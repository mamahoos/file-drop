from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config.storage import StorageConfig
from app.database.models.user import User, UserRole
from app.schemas.user import UserCreate
from app.services.auth_service import AuthService


async def ensure_bootstrap_developer(db: AsyncSession) -> None:
    username = StorageConfig.bootstrap_username
    password = StorageConfig.bootstrap_password
    if not username or not password:
        return
    count = await db.scalar(select(func.count()).select_from(User))
    if count:
        return
    await AuthService(db).create_user(
        UserCreate(
            username=username,
            password=password,
            role=UserRole.DEVELOPER,
        )
    )
