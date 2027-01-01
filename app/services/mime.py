_TEXT_BYTES = frozenset({9, 10, 13, *range(32, 127)})
_MP4_BRANDS = frozenset({b"isom", b"iso2", b"mp41", b"mp42", b"avc1", b"dash"})


def sniff_mime(content: bytes) -> str:
    """MIME from magic bytes. Client Content-Type and filename are not trusted."""
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if content.startswith(b"GIF87a") or content.startswith(b"GIF89a"):
        return "image/gif"
    if content.startswith(b"%PDF-"):
        return "application/pdf"
    if content.startswith(b"PK\x03\x04"):
        return "application/zip"
    if len(content) >= 12 and content.startswith(b"RIFF") and content[8:12] == b"WEBP":
        return "image/webp"
    if len(content) >= 12 and content[4:8] == b"ftyp" and content[8:12] in _MP4_BRANDS:
        return "video/mp4"
    sample = content[:8192]
    if sample and all(byte in _TEXT_BYTES for byte in sample):
        return "text/plain"
    return "application/octet-stream"


_MIME_TOKEN_CHARS = frozenset("abcdefghijklmnopqrstuvwxyz0123456789.-+")
_FORBIDDEN_MIME = frozenset(
    {
        "application/octet-stream",
        "application/*",
        "*/*",
        "text/html",
        "text/javascript",
        "application/javascript",
        "application/x-javascript",
        "application/xhtml+xml",
        "image/svg+xml",
        "application/x-msdownload",
        "application/x-dosexec",
    }
)
_MAX_MIME_RULES = 32
_MAX_MIME_TOKEN = 64


def parse_allowlist(raw: str | None) -> list[str]:
    if not raw:
        return []
    return [part.strip().lower() for part in raw.split(",") if part.strip()]


def normalize_mime_allowlist(raw: str) -> str:
    parts = parse_allowlist(raw)
    if len(parts) > _MAX_MIME_RULES:
        raise ValueError("Too many MIME rules")
    cleaned: list[str] = []
    for part in parts:
        if part in _FORBIDDEN_MIME:
            raise ValueError(f"Rejected MIME rule: {part}")
        if part.count("/") != 1 or len(part) > _MAX_MIME_TOKEN:
            raise ValueError(f"Invalid MIME rule: {part}")
        main, sub = part.split("/", 1)
        if not main or not sub:
            raise ValueError(f"Invalid MIME rule: {part}")
        if main == "*" or (sub == "*" and main == "application"):
            raise ValueError(f"Rejected MIME rule: {part}")
        if any(ch not in _MIME_TOKEN_CHARS for ch in main):
            raise ValueError(f"Invalid MIME rule: {part}")
        if sub != "*" and any(ch not in _MIME_TOKEN_CHARS for ch in sub):
            raise ValueError(f"Invalid MIME rule: {part}")
        if part not in cleaned:
            cleaned.append(part)
    return ",".join(cleaned)


def optional_mime_allowlist(raw: str | None) -> str | None:
    if raw is None or not str(raw).strip():
        return None
    return normalize_mime_allowlist(raw) or None


def mime_allowed(mime: str | None, allowlist: list[str]) -> bool:
    if not allowlist:
        return False
    value = (mime or "application/octet-stream").lower()
    for rule in allowlist:
        if rule.endswith("/*"):
            if value.startswith(rule[:-1]):
                return True
        elif value == rule:
            return True
    return False


def effective_allowlist(user_raw: str | None, global_raw: str | None) -> list[str]:
    user_list = parse_allowlist(user_raw)
    if user_list:
        return user_list
    return parse_allowlist(global_raw)
