import pytest

from app.services.bootstrap import require_bootstrap_credentials


def test_missing_bootstrap_pair_is_skipped() -> None:
    require_bootstrap_credentials(None, None)
    require_bootstrap_credentials("admin", None)
    require_bootstrap_credentials(None, "password1")


def test_placeholder_bootstrap_password_is_rejected() -> None:
    with pytest.raises(RuntimeError):
        require_bootstrap_credentials("admin", "change-me-long-password")
    with pytest.raises(RuntimeError):
        require_bootstrap_credentials("admin", "short")
    require_bootstrap_credentials("admin", "correct-horse-battery")
