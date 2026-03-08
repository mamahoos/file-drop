# ==========================================
#  POSTGRES CONFIGURATION
# ==========================================

from urllib.parse import quote_plus

from pydantic import Field

from app.config.base import BaseConfig


class PostgresConfigClass(BaseConfig):
    host: str = Field(default="localhost", alias="POSTGRES_HOST")
    port: int = Field(default=5432, alias="POSTGRES_PORT")
    user: str = Field(default="postgres", alias="POSTGRES_USER")
    password: str = Field(default="postgres", alias="POSTGRES_PASSWORD")
    database: str = Field(default="fast_upload", alias="POSTGRES_DB")

    @property
    def dsn(self) -> str:
        user_escaped = quote_plus(self.user)
        password_escaped = quote_plus(self.password)
        return f"postgresql+asyncpg://{user_escaped}:{password_escaped}@{self.host}:{self.port}/{self.database}"

    @property
    def sync_dsn(self) -> str:
        """Synchronous DSN for Alembic (psycopg driver)."""
        user_escaped = quote_plus(self.user)
        password_escaped = quote_plus(self.password)
        return f"postgresql+psycopg://{user_escaped}:{password_escaped}@{self.host}:{self.port}/{self.database}"


PostgresConfig = PostgresConfigClass()  # type: ignore[call-arg]
__all__ = ("PostgresConfig", "PostgresConfigClass")
