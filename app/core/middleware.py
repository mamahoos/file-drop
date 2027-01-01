# ==========================================
#  CUSTOM MIDDLEWARE: IP BLOCKING
# ==========================================

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.limits import BLOCK_KEY_PREFIX
from app.core.redis_client import get_redis


class IPBlockingMiddleware(BaseHTTPMiddleware):
    """Middleware to block requests from banned IPs."""

    async def dispatch(
        self,
        request: Request,
        call_next,
    ) -> Response:
        if request.url.path == "/healthz":
            return await call_next(request)
        client_ip = self._get_client_ip(request)
        redis_client = await get_redis()
        blocked_key = f"{BLOCK_KEY_PREFIX}{client_ip}"
        if await redis_client.get(blocked_key):
            return Response(
                content='{"detail":"IP blocked"}',
                status_code=403,
                media_type="application/json",
            )
        return await call_next(request)

    def _get_client_ip(self, request: Request) -> str:
        forwarded = request.headers.get("X-Forwarded-For")
        if forwarded:
            return forwarded.split(",")[0].strip()
        return request.client.host if request.client else "unknown"
