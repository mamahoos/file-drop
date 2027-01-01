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


def parse_allowlist(raw: str | None) -> list[str]:
    if not raw:
        return []
    return [part.strip().lower() for part in raw.split(",") if part.strip()]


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
