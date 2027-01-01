from pathlib import Path

DOCKERFILE = Path(__file__).resolve().parents[1] / "Dockerfile"


def test_runtime_copies_only_app_consoles() -> None:
    text = DOCKERFILE.read_text()
    assert "COPY --from=builder /usr/local/bin/uvicorn /usr/local/bin/uvicorn" in text
    assert "COPY --from=builder /usr/local/bin/alembic /usr/local/bin/alembic" in text
    assert "COPY --from=builder /usr/local/bin /usr/local/bin" not in text


def test_entrypoint_is_executable_before_dropping_root() -> None:
    text = DOCKERFILE.read_text()
    chmod_at = text.find("chmod +x /app/entrypoint.sh")
    user_at = text.find("USER appuser")
    assert chmod_at != -1
    assert user_at != -1
    assert chmod_at < user_at
