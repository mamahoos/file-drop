# ==========================================
#  SETTINGS REPOSITORY
# ==========================================

from sqlalchemy import select

from app.database.models.settings import Setting
from app.repositories.base import BaseRepository


class SettingsRepository(BaseRepository[Setting]):
    """Settings repository for dynamic configuration."""

    def __init__(self, session) -> None:
        super().__init__(session, Setting)

    async def get_by_key(self, key: str) -> Setting | None:
        """Get setting by key."""
        result = await self.session.execute(
            select(Setting).where(Setting.key == key)
        )
        return result.scalar_one_or_none()

    async def get_value(self, key: str, default: str = "") -> str:
        """Get setting value by key, return default if not found."""
        setting = await self.get_by_key(key)
        return setting.value if setting else default
