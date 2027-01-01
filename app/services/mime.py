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
