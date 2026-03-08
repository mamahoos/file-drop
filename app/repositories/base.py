# ==========================================
#  BASE REPOSITORY
# ==========================================

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database.models.base import Base


class BaseRepository[ModelT: Base]:
    """Base repository with common CRUD operations."""

    def __init__(self, session: AsyncSession, model: type[ModelT]) -> None:
        self.session = session
        self.model = model

    async def get_by_id(self, id: int) -> ModelT | None:
        """Get entity by primary key."""
        result = await self.session.execute(
            select(self.model).where(self.model.id == id)
        )
        return result.scalar_one_or_none()
