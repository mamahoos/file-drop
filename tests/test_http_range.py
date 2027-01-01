import pytest

from app.core.http_range import parse_bytes_range


def test_missing_header_means_whole_object() -> None:
    assert parse_bytes_range(None, 16) is None
    assert parse_bytes_range("", 16) is None


def test_inclusive_and_suffix_ranges() -> None:
    assert parse_bytes_range("bytes=0-4", 16) == (0, 4)
    assert parse_bytes_range("bytes=5-", 16) == (5, 15)
    assert parse_bytes_range("bytes=-4", 16) == (12, 15)


def test_unsatisfiable_and_bad_units_raise() -> None:
    with pytest.raises(ValueError):
        parse_bytes_range("bytes=99-120", 16)
    with pytest.raises(ValueError):
        parse_bytes_range("items=0-1", 16)
    with pytest.raises(ValueError):
        parse_bytes_range("bytes=8-2", 16)
