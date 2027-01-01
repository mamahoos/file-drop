from datetime import UTC, datetime, timedelta

from app.services.series import fill_daily_series


def test_fill_daily_series_pads_zeros_and_keeps_order() -> None:
    now = datetime(2027, 1, 14, 15, 0, tzinfo=UTC)
    by_day = {
        "2027-01-14": (2, 40),
        "2027-01-02": (1, 10),
    }
    series = fill_daily_series(now=now, days=14, by_day=by_day)
    assert len(series) == 14
    assert series[0]["day"] == "2027-01-01"
    assert series[0]["files"] == 0
    assert series[1]["day"] == "2027-01-02"
    assert series[1]["files"] == 1
    assert series[1]["bytes"] == 10
    assert series[-1] == {"day": "2027-01-14", "files": 2, "bytes": 40}
