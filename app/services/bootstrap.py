from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config.security import is_placeholder_secret
from app.config.storage import StorageConfig
from app.database.models.user import User, UserRole
from app.schemas.user import UserCreate
from app.services.auth_service import AuthService


def require_bootstrap_credentials(username: str | None, password: str | None) -> None:
    if not username or not password:
        return
    if is_placeholder_secret(password, min_length=8):
        raise RuntimeError("BOOTSTRAP_PASSWORD is still a placeholder")


async def ensure_bootstrap_developer(db: AsyncSession) -> None:
    username = StorageConfig.bootstrap_username
    password = StorageConfig.bootstrap_password
    require_bootstrap_credentials(username, password)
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
