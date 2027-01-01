from importlib.metadata import version


def _triple(name: str) -> tuple[int, int, int]:
    parts = version(name).split(".")[:3]
    major, minor, patch = (int(p) for p in parts)
    return major, minor, patch


def test_anyio_and_certifi_meet_advisory_floors() -> None:
    assert _triple("anyio") >= (4, 14, 2)
    assert _triple("certifi") >= (2026, 10, 19)
