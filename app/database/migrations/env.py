# ==========================================
#  ALEMBIC ENV - Uses PostgresConfig from env
# ==========================================

import os
import sys

from logging.config import fileConfig

from alembic import context
from sqlalchemy import pool
from sqlalchemy.engine import create_engine

# Ensure project root is on path when running alembic from any cwd
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")))

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Import Base and all models so metadata is populated for autogenerate
from app.database.models.base import Base
from app.database import models  # noqa: F401

target_metadata = Base.metadata

from app.config.postgres import PostgresConfig


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    context.configure(
        url=PostgresConfig.sync_dsn,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode with sync engine (psycopg)."""
    connectable = create_engine(
        PostgresConfig.sync_dsn,
        poolclass=pool.NullPool,
    )

    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
