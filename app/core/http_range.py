def parse_bytes_range(header: str | None, size: int) -> tuple[int, int] | None:
    """Inclusive (start, end), or None when the client wants the whole object.

    Raises ValueError when a Range header is present but unsatisfiable.
    """
    if not header:
        return None
    raw = header.strip()
    if not raw.lower().startswith("bytes="):
        raise ValueError("unsupported range unit")
    spec = raw.split("=", 1)[1].split(",")[0].strip()
    if "-" not in spec:
        raise ValueError("invalid range")
    start_s, end_s = spec.split("-", 1)
    if size <= 0:
        raise ValueError("empty object")
    if start_s == "":
        suffix = int(end_s)
        if suffix <= 0:
            raise ValueError("invalid range")
        start = max(0, size - suffix)
        end = size - 1
    else:
        start = int(start_s)
        end = int(end_s) if end_s else size - 1
    if start < 0 or start >= size or end < start:
        raise ValueError("unsatisfiable range")
    return start, min(end, size - 1)
