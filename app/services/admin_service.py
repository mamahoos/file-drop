# ==========================================
#  SERVICE LAYER: ADMIN PANEL
# ==========================================

import asyncio
from datetime import UTC, datetime, timedelta

from sqlalchemy import and_, case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from fastapi import Request

from app.config import StorageConfig
from app.core.client_ip import get_client_ip
from app.core.limits import (
    BLOCK_KEY_PREFIX,
    BLOCK_SECONDS,
    DEFAULT_RATE_LIMIT,
    LIST_CAP,
)
from app.core.redis_client import get_redis
from app.services.garage_admin import fetch_disk
from app.services.mime import normalize_mime_allowlist
from app.services.series import fill_daily_series
from app.database.models.audit_log import AuditLog
from app.database.models.blocked_ip import BlockedIP
from app.database.models.file import DownloadLink, File
from app.database.models.invite import Invite
from app.database.models.settings import Setting
from app.database.models.user import User
from app.repositories.audit_log import AuditLogRepository
from app.repositories.blocked_ip import BlockedIPRepository
from app.repositories.file import DownloadLinkRepository, FileRepository
from app.repositories.settings import SettingsRepository
from app.repositories.user import UserRepository


async def _scan_keys(redis, pattern: str, *, cap: int = 200) -> list[str]:
    cursor = 0
    found: list[str] = []
    for _ in range(32):
        cursor, batch = await redis.scan(cursor=cursor, match=pattern, count=50)
        found.extend(str(item) for item in batch)
        if cursor == 0 or len(found) >= cap:
            break
    return found[:cap]


class AdminService:
    """Admin panel business logic."""

    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.user_repo = UserRepository(db)
        self.file_repo = FileRepository(db)
        self.link_repo = DownloadLinkRepository(db)
        self.settings_repo = SettingsRepository(db)
        self.audit_repo = AuditLogRepository(db)
        self.blocked_repo = BlockedIPRepository(db)

    async def get_analytics(self) -> dict:
        """Usage, top files, and invite funnel for the Ops surface."""
        now = datetime.now(UTC)

        files_result = await self.db.execute(
            select(
                func.count(File.id).label("total_files"),
                func.coalesce(func.sum(File.size_bytes), 0).label("total_bytes"),
            )
        )
        file_row = files_result.one()
        total_files = int(file_row.total_files or 0)
        total_bytes = int(file_row.total_bytes or 0)

        total_downloads = int(
            (
                await self.db.execute(
                    select(func.coalesce(func.sum(DownloadLink.download_count), 0))
                )
            ).scalar()
            or 0
        )

        user_counts = (
            await self.db.execute(
                select(
                    func.count(User.id),
                    func.coalesce(
                        func.sum(case((User.is_active.is_(True), 1), else_=0)), 0
                    ),
                )
            )
        ).one()
        total_users = int(user_counts[0] or 0)
        active_users = int(user_counts[1] or 0)

        by_role: dict[str, int] = {"user": 0, "superuser": 0, "developer": 0}
        role_rows = await self.db.execute(
            select(User.role, func.count(User.id)).group_by(User.role)
        )
        for role, count in role_rows.all():
            by_role[str(role.value if hasattr(role, "value") else role)] = int(count)

        quota_hot = int(
            (
                await self.db.execute(
                    select(func.count(User.id)).where(
                        User.upload_quota_bytes.is_not(None),
                        User.upload_quota_bytes > 0,
                        User.uploaded_bytes * 10 >= User.upload_quota_bytes * 8,
                    )
                )
            ).scalar()
            or 0
        )

        blocked_ips = int(
            (await self.db.execute(select(func.count(BlockedIP.id)))).scalar() or 0
        )

        link_status = case(
            (DownloadLink.is_active.is_(False), "revoked"),
            (
                and_(
                    DownloadLink.expires_at.is_not(None),
                    DownloadLink.expires_at < now,
                ),
                "expired",
            ),
            (
                and_(
                    DownloadLink.max_downloads.is_not(None),
                    DownloadLink.download_count >= DownloadLink.max_downloads,
                ),
                "exhausted",
            ),
            else_="open",
        )
        links: dict[str, int] = {"open": 0, "revoked": 0, "expired": 0, "exhausted": 0}
        link_rows = await self.db.execute(
            select(link_status, func.count(DownloadLink.id)).group_by(link_status)
        )
        for status, count in link_rows.all():
            links[str(status)] = int(count)

        downloads_sub = (
            select(
                DownloadLink.file_id,
                func.coalesce(func.sum(DownloadLink.download_count), 0).label(
                    "downloads"
                ),
                func.count(DownloadLink.id).label("link_count"),
            )
            .group_by(DownloadLink.file_id)
            .subquery()
        )
        top_rows = await self.db.execute(
            select(
                File.id,
                File.filename,
                File.size_bytes,
                File.mime_type,
                User.username,
                func.coalesce(downloads_sub.c.downloads, 0),
                func.coalesce(downloads_sub.c.link_count, 0),
            )
            .join(User, User.id == File.uploader_id)
            .outerjoin(downloads_sub, downloads_sub.c.file_id == File.id)
            .order_by(
                func.coalesce(downloads_sub.c.downloads, 0).desc(),
                File.size_bytes.desc(),
            )
            .limit(8)
        )
        top_files = [
            {
                "id": row[0],
                "filename": row[1],
                "size_bytes": int(row[2] or 0),
                "mime_type": row[3],
                "uploader": row[4],
                "downloads": int(row[5] or 0),
                "link_count": int(row[6] or 0),
            }
            for row in top_rows.all()
        ]

        invite_status = case(
            (Invite.is_revoked.is_(True), "revoked"),
            (Invite.used_at.is_not(None), "used"),
            (
                and_(Invite.expires_at.is_not(None), Invite.expires_at < now),
                "expired",
            ),
            else_="open",
        )
        funnel = {"open": 0, "used": 0, "revoked": 0, "expired": 0}
        invite_rows = await self.db.execute(
            select(invite_status, func.count(Invite.id)).group_by(invite_status)
        )
        for status, count in invite_rows.all():
            funnel[str(status)] = int(count)
        minted = sum(funnel.values())
        used = funnel["used"]
        conversion_pct = round(100.0 * used / minted, 1) if minted else 0.0

        usage = {
            "files": total_files,
            "storage_bytes": total_bytes,
            "downloads": total_downloads,
            "users_total": total_users,
            "users_active": active_users,
            "users_disabled": total_users - active_users,
            "users_by_role": by_role,
            "quota_hot": quota_hot,
            "blocked_ips": blocked_ips,
            "links": links,
        }
        start = now.replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(
            days=13
        )
        upload_rows = await self.db.execute(
            select(File.created_at, File.size_bytes).where(File.created_at >= start)
        )
        by_day: dict[str, tuple[int, int]] = {}
        for stamp, nbytes in upload_rows.all():
            if stamp is None:
                continue
            aware = stamp if stamp.tzinfo else stamp.replace(tzinfo=UTC)
            key = aware.astimezone(UTC).date().isoformat()
            files, total = by_day.get(key, (0, 0))
            by_day[key] = (files + 1, total + int(nbytes or 0))
        garage_disk = await asyncio.to_thread(fetch_disk)
        if isinstance(garage_disk, dict) and garage_disk.get("ok"):
            usage["garage_used_bytes"] = garage_disk["used_bytes"]
            usage["garage_assigned_bytes"] = garage_disk["assigned_bytes"]

        return {
            "total_files": total_files,
            "total_storage_bytes": total_bytes,
            "total_downloads": total_downloads,
            "active_users": active_users,
            "blocked_ips": blocked_ips,
            "usage": usage,
            "top_files": top_files,
            "invite_funnel": {
                "minted": minted,
                "conversion_pct": conversion_pct,
                **funnel,
            },
            "series": {
                "uploads": fill_daily_series(now=now, days=14, by_day=by_day),
            },
        }

    ANALYTICS_FIELDS = ("section", "key", "value")

    def analytics_export_rows(self, payload: dict) -> list[dict]:
        rows: list[dict] = []

        def walk(section: str, obj, prefix: str = "") -> None:
            if isinstance(obj, dict):
                for key, value in obj.items():
                    next_prefix = f"{prefix}{key}." if prefix else f"{key}."
                    walk(section, value, next_prefix)
                return
            rows.append({"section": section, "key": prefix.rstrip("."), "value": obj})

        walk("usage", payload.get("usage") or {})
        walk("invite_funnel", payload.get("invite_funnel") or {})
        for item in payload.get("top_files") or []:
            rows.append(
                {
                    "section": "top_file",
                    "key": item.get("filename"),
                    "value": item.get("downloads"),
                }
            )
        return rows

    async def list_abuse(self) -> dict:
        redis_blocks: list[dict] = []
        limiter_key_count = 0
        redis_ok = True
        try:
            redis = await get_redis()
            for key in await _scan_keys(redis, f"{BLOCK_KEY_PREFIX}*", cap=200):
                ttl = int(await redis.ttl(key))
                ip = str(key)[len(BLOCK_KEY_PREFIX) :]
                if not ip:
                    continue
                redis_blocks.append({"ip": ip, "ttl_seconds": max(ttl, 0)})
            redis_blocks.sort(key=lambda row: row["ttl_seconds"])
            limiter_key_count = len(await _scan_keys(redis, "LIMITS:*", cap=200))
        except Exception:
            redis_ok = False

        db_rows = await self.blocked_repo.list_recent(50)
        db_blocks = [
            {
                "ip": row.ip_address,
                "reason": row.reason,
                "blocked_at": row.blocked_at.isoformat() if row.blocked_at else None,
            }
            for row in db_rows
        ]
        return {
            "default_limit": DEFAULT_RATE_LIMIT,
            "block_seconds": BLOCK_SECONDS,
            "redis_ok": redis_ok,
            "redis_blocks": redis_blocks,
            "limiter_key_count": limiter_key_count,
            "db_blocks": db_blocks,
            "read_only": True,
        }

    AUDIT_FIELDS = (
        "id",
        "action",
        "user_id",
        "username",
        "ip_address",
        "details",
        "resource_type",
        "resource_id",
        "created_at",
    )

    async def list_audit(self, limit: int = 50, skip: int = 0) -> list[dict]:
        rows = await self.audit_repo.list_recent(
            skip=max(0, skip), limit=max(1, min(limit, 500))
        )
        user_ids = {row.user_id for row in rows if row.user_id}
        names: dict[int, str] = {}
        if user_ids:
            result = await self.db.execute(
                select(User.id, User.username).where(User.id.in_(user_ids))
            )
            names = {uid: name for uid, name in result.all()}
        return [
            {
                "id": row.id,
                "action": row.action,
                "user_id": row.user_id,
                "username": names.get(row.user_id) if row.user_id else None,
                "ip_address": row.ip_address,
                "details": row.details,
                "resource_type": row.resource_type,
                "resource_id": row.resource_id,
                "created_at": row.created_at.isoformat() if row.created_at else None,
            }
            for row in rows
        ]

    async def count_audit(self) -> int:
        return await self.audit_repo.count_all()

    def as_csv(self, fieldnames: list[str] | tuple[str, ...], rows: list[dict]) -> str:
        import csv
        from io import StringIO

        buf = StringIO()
        writer = csv.DictWriter(buf, fieldnames=list(fieldnames), extrasaction="ignore")
        writer.writeheader()
        for row in rows:
            writer.writerow(
                {
                    key: "" if row.get(key) is None else row.get(key)
                    for key in fieldnames
                }
            )
        return buf.getvalue()

    def audit_csv(self, rows: list[dict]) -> str:
        return self.as_csv(self.AUDIT_FIELDS, rows)

    PEOPLE_FIELDS = (
        "id",
        "username",
        "email",
        "role",
        "is_active",
        "upload_quota_bytes",
        "upload_quota_count",
        "uploaded_bytes",
        "upload_count",
        "allowed_mime_types",
    )

    INVITE_FIELDS = (
        "id",
        "role",
        "status",
        "upload_quota_bytes",
        "upload_quota_count",
        "allowed_mime_types",
        "expires_at",
        "used_at",
        "used_by_username",
        "is_revoked",
        "invite_path",
    )

    async def people_export_rows(self) -> list[dict]:
        users = await self.user_repo.get_all(limit=LIST_CAP)
        rows = []
        for user in users:
            rows.append(
                {
                    "id": user.id,
                    "username": user.username,
                    "email": user.email,
                    "role": user.role.value
                    if hasattr(user.role, "value")
                    else str(user.role),
                    "is_active": user.is_active,
                    "upload_quota_bytes": user.upload_quota_bytes,
                    "upload_quota_count": user.upload_quota_count,
                    "uploaded_bytes": user.uploaded_bytes,
                    "upload_count": user.upload_count,
                    "allowed_mime_types": user.allowed_mime_types,
                }
            )
        return rows

    async def invite_export_rows(self) -> list[dict]:
        from app.services.invite_service import InviteService

        service = InviteService(self.db)
        rows = []
        for invite in await service.list_recent():
            item = service.to_response(invite)
            rows.append(
                {
                    "id": item.id,
                    "role": item.role.value
                    if hasattr(item.role, "value")
                    else str(item.role),
                    "status": item.status,
                    "upload_quota_bytes": item.upload_quota_bytes,
                    "upload_quota_count": item.upload_quota_count,
                    "allowed_mime_types": item.allowed_mime_types,
                    "expires_at": item.expires_at.isoformat()
                    if item.expires_at
                    else None,
                    "used_at": item.used_at.isoformat() if item.used_at else None,
                    "used_by_username": item.used_by_username,
                    "is_revoked": item.is_revoked,
                    "invite_path": item.invite_path,
                }
            )
        return rows

    async def record(
        self,
        request: Request | None,
        action: str,
        user_id: int | None = None,
        details: str | None = None,
        resource_type: str | None = None,
        resource_id: int | None = None,
    ) -> None:
        ip = get_client_ip(request) if request is not None else None
        await self.log_audit(
            action,
            user_id=user_id,
            ip_address=ip,
            details=details,
            resource_type=resource_type,
            resource_id=resource_id,
        )

    async def log_audit(
        self,
        action: str,
        user_id: int | None = None,
        ip_address: str | None = None,
        details: str | None = None,
        resource_type: str | None = None,
        resource_id: int | None = None,
    ) -> None:
        """Log an audit event."""
        log = AuditLog(
            action=action,
            user_id=user_id,
            ip_address=ip_address,
            details=details,
            resource_type=resource_type,
            resource_id=resource_id,
        )
        self.db.add(log)
        await self.db.flush()

    ALLOWED_SETTINGS = frozenset(
        {"mime_allowlist", "allow_uploads", "max_file_size_bytes"}
    )
    DEFAULTS = {
        "mime_allowlist": None,  # filled from StorageConfig
        "allow_uploads": "true",
        "max_file_size_bytes": "104857600",
    }

    def normalize_mime_allowlist(self, raw: str) -> str:
        return normalize_mime_allowlist(raw)

    def normalize_setting(self, key: str, raw: str) -> str:
        if key == "mime_allowlist":
            return self.normalize_mime_allowlist(raw)
        if key == "allow_uploads":
            return (
                "true"
                if str(raw).strip().lower() in {"1", "true", "yes", "on"}
                else "false"
            )
        if key == "max_file_size_bytes":
            try:
                n = int(str(raw).strip())
            except ValueError as exc:
                raise ValueError("Max size must be an integer") from exc
            if n < 1024 or n > 1073741824:
                raise ValueError("Max size must be between 1 KB and 1 GB")
            return str(n)
        raise ValueError("Unknown setting")

    def default_for(self, key: str) -> str:
        if key == "mime_allowlist":
            return StorageConfig.default_mime_allowlist
        return self.DEFAULTS[key]

    async def public_settings(self) -> dict:
        out: dict = {"fail_closed": True}
        for key in self.ALLOWED_SETTINGS:
            stored = await self.settings_repo.get_by_key(key)
            out[key] = stored.value if stored else self.default_for(key)
            out[f"{key}_source"] = "db" if stored else "default"
        out["allow_uploads"] = out["allow_uploads"].lower() in {
            "1",
            "true",
            "yes",
            "on",
        }
        out["max_file_size_bytes"] = int(out["max_file_size_bytes"])
        return out

    async def get_setting(self, key: str) -> Setting | None:
        """Get setting by key."""
        return await self.settings_repo.get_by_key(key)

    async def set_setting(
        self, key: str, value: str, description: str | None = None
    ) -> Setting:
        """Create or update setting."""
        setting = await self.settings_repo.get_by_key(key)
        if setting:
            setting.value = value
            if description is not None:
                setting.description = description
        else:
            setting = Setting(key=key, value=value, description=description)
            self.db.add(setting)
        await self.db.flush()
        await self.db.refresh(setting)
        return setting
