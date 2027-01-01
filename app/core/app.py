# ==========================================
#  FASTAPI APPLICATION FACTORY
# ==========================================

import logging
from logging.handlers import RotatingFileHandler
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from app.config import RedisConfig
from app.core.client_ip import get_client_ip
from app.core.limits import BLOCK_KEY_PREFIX, BLOCK_SECONDS, DEFAULT_RATE_LIMIT
from app.core.middleware import IPBlockingMiddleware
from app.core.redis_client import get_redis

# ==========================================
#  LOGGING SETUP
# ==========================================

LOG_DIR = Path("logs")
LOG_DIR.mkdir(exist_ok=True)

file_handler = RotatingFileHandler(
    LOG_DIR / "app.log",
    maxBytes=10 * 1024 * 1024,  # 10 MB
    backupCount=5,
    encoding="utf-8",
)
file_handler.setLevel(logging.INFO)
file_handler.setFormatter(
    logging.Formatter("%(asctime)s - %(name)s - %(levelname)s - %(message)s")
)

logging.basicConfig(
    level=logging.INFO,
    handlers=[file_handler],
)
logger = logging.getLogger(__name__)


def create_app(*, lifespan=None) -> FastAPI:
    """Create and configure FastAPI application."""
    from app.config.base import is_testing

    storage_uri = "memory://" if is_testing() else RedisConfig.url
    limiter = Limiter(
        key_func=get_client_ip,
        storage_uri=storage_uri,
        default_limits=[DEFAULT_RATE_LIMIT],
    )

    app = FastAPI(
        title="Fast Upload Service",
        description="Production-ready file upload/download service with Admin Panel",
        version="0.1.0",
        lifespan=lifespan,
    )

    app.state.limiter = limiter

    async def rate_limit_exceeded_handler(request: Request, exc: RateLimitExceeded):
        """On 429, add IP to block list for abuse prevention."""
        client_ip = get_client_ip(request)
        try:
            redis_client = await get_redis()
            await redis_client.setex(
                f"{BLOCK_KEY_PREFIX}{client_ip}",
                BLOCK_SECONDS,
                "1",
            )
        except Exception as e:
            logger.warning("Failed to block IP %s: %s", client_ip, e)
        return await _rate_limit_exceeded_handler(request, exc)

    app.add_exception_handler(RateLimitExceeded, rate_limit_exceeded_handler)
    app.add_middleware(SlowAPIMiddleware)
    app.add_middleware(IPBlockingMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://127.0.0.1:5173",
            "http://localhost:5173",
        ],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["Authorization", "Content-Type"],
    )

    class CachedStaticFiles(StaticFiles):
        async def get_response(self, path, scope):
            response = await super().get_response(path, scope)
            response.headers["Cache-Control"] = (
                "public, max-age=86400, stale-while-revalidate=604800"
            )
            return response

    static_path = Path(__file__).parent.parent / "static"
    if static_path.exists():
        app.mount(
            "/static", CachedStaticFiles(directory=str(static_path)), name="static"
        )

    templates_path = Path(__file__).parent.parent / "templates"
    if templates_path.exists():
        app.state.templates = Jinja2Templates(directory=str(templates_path))

    return app
