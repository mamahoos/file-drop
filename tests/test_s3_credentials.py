import pytest

from app.config.storage import require_s3_credentials


def test_s3_check_skips_local_and_testing() -> None:
    require_s3_credentials("local", "", "", testing=False)
    require_s3_credentials("s3", "CHANGE_ME", "CHANGE_ME", testing=True)


def test_s3_check_rejects_example_and_placeholder_keys() -> None:
    with pytest.raises(RuntimeError):
        require_s3_credentials(
            "s3", "CHANGE_ME", "real-secret-key-value-32chars", testing=False
        )
    with pytest.raises(RuntimeError):
        require_s3_credentials(
            "s3",
            "GK1234567890abcdef12",
            "replace-with-secret-access-key-min-32-chars",
            testing=False,
        )
    require_s3_credentials(
        "s3",
        "GK" + "a" * 16,
        "s" * 32,
        testing=False,
    )
