# ==========================================
#  SETTINGS MODEL (Dynamic Configuration)
# ==========================================

from sqlalchemy import String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.models.base import Base, TimestampMixin


class Setting(Base, TimestampMixin):
    """Dynamic system settings stored in database, cached via Redis."""

    __tablename__ = "settings"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    key: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    value: Mapped[str] = mapped_column(Text)
    description: Mapped[str | None] = mapped_column(String(512), nullable=True)
