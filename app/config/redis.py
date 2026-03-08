# ==========================================
#  REDIS CONFIGURATION
# ==========================================

from pydantic import Field

from app.config.base import BaseConfig


class RedisConfigClass(BaseConfig):
    host: str = Field(default="redis", alias="REDIS_HOST")
    port: int = Field(default=6379, alias="REDIS_PORT")
    db: int = Field(default=0, alias="REDIS_DB")
    password: str | None = Field(default=None, alias="REDIS_PASSWORD")

    @property
    def url(self) -> str:
        auth = f":{self.password}@" if self.password else ""
        return f"redis://{auth}{self.host}:{self.port}/{self.db}"


RedisConfig = RedisConfigClass()  # type: ignore[call-arg]
__all__ = ("RedisConfig", "RedisConfigClass")
