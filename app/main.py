# ==========================================
#  APPLICATION ENTRY POINT
# ==========================================

from contextlib import asynccontextmanager

from app.core.app import create_app
from app.core.redis_client import close_redis
from app.database.connection import init_async_engine
from app.routers import admin, auth, files


@asynccontextmanager
async def lifespan(app):
    """Application lifespan: startup and shutdown."""
    await init_async_engine()
    yield
    await close_redis()


app = create_app(lifespan=lifespan)

# Include routers
app.include_router(auth.router, prefix="/api")
app.include_router(files.router)
app.include_router(admin.router, prefix="/api")
