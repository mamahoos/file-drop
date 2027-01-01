from datetime import UTC, date, datetime, timedelta


def fill_daily_series(
    *,
    now: datetime,
    days: int = 14,
    by_day: dict[str, tuple[int, int]],
) -> list[dict[str, int | str]]:
    end = now.astimezone(UTC).date()
    start = end - timedelta(days=days - 1)
    series: list[dict[str, int | str]] = []
    cursor: date = start
    while cursor <= end:
        key = cursor.isoformat()
        files, nbytes = by_day.get(key, (0, 0))
        series.append({"day": key, "files": int(files), "bytes": int(nbytes)})
        cursor += timedelta(days=1)
    return series
