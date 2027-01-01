from pathlib import Path

IGNORE = Path(__file__).resolve().parents[1] / ".dockerignore"


def test_dockerignore_keeps_env_and_local_data_out_of_context() -> None:
    lines = {
        line.strip()
        for line in IGNORE.read_text().splitlines()
        if line.strip() and not line.strip().startswith("#")
    }
    for entry in (".env", ".env.*", "uploads", "logs", "graphify-out"):
        assert entry in lines
