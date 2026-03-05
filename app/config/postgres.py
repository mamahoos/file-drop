from .base import BaseConfig, Field


class PostgresConfig(BaseConfig):
    host    : str = Field(..., alias="POSTGRES_HOST")
    port    : int = Field(..., alias="POSTGRES_PORT")
    user    : str = Field(..., alias="POSTGRES_USER")
    password: str = Field(..., alias="POSTGRES_PASSWORD")
    database: str = Field(..., alias="POSTGRES_DB")

    @property
    def async_dsn(self) -> str:
        return f"postgresql+asyncpg://{self.user}:{self.password}@{self.host}:{self.port}/{self.database}"

    @property
    def sync_dsn(self) -> str:
        return f"postgresql://{self.user}:{self.password}@{self.host}:{self.port}/{self.database}"

Postgres = PostgresConfig() # pyright: ignore[reportCallIssue]