# ==========================================
#  BLOCKED IP MODEL
# ==========================================

from datetime import datetime

from sqlalchemy import DateTime, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database.models.base import Base


class BlockedIP(Base):
    """Blocked IP addresses for abuse prevention."""

    __tablename__ = "blocked_ips"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    ip_address: Mapped[str] = mapped_column(String(45), unique=True, index=True)
    blocked_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
    )
    reason: Mapped[str | None] = mapped_column(String(256), nullable=True)
