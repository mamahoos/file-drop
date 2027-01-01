from contextlib import asynccontextmanager

from app.config.base import is_testing
from app.config.security import SecurityConfig, require_production_secret
from app.config.storage import StorageConfig, require_s3_credentials
from app.core.app import create_app
from app.core.redis_client import close_redis
from app.database.connection import async_session_factory, init_async_engine
from app.routers import admin, auth, files, pages
from app.services.bootstrap import ensure_bootstrap_developer


@asynccontextmanager
async def lifespan(app):
    require_production_secret(SecurityConfig.secret_key, testing=is_testing())
    require_s3_credentials(
        StorageConfig.backend,
        StorageConfig.s3_access_key,
        StorageConfig.s3_secret_key,
        testing=is_testing(),
    )
    await init_async_engine()
    if not is_testing():
        async with async_session_factory() as session:
            await ensure_bootstrap_developer(session)
            await session.commit()
    yield
    await close_redis()


app = create_app(lifespan=lifespan)
app.include_router(pages.router)
app.include_router(auth.router, prefix="/api")
app.include_router(files.router)
app.include_router(admin.router, prefix="/api")
