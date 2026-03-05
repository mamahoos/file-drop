from dataclasses import dataclass

from .postgres import Postgres, PostgresConfig
# from .auth import AuthConfig

@dataclass(slots=True)
class Settings:
    database: PostgresConfig = Postgres
    # self.auth = AuthConfig()

settings = Settings()