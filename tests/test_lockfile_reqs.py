import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_lockfile_reqs_lists_floored_packages_without_pip() -> None:
    out = subprocess.check_output(
        [
            sys.executable,
            str(ROOT / "scripts" / "poetry_lock_reqs.py"),
            str(ROOT / "poetry.lock"),
        ],
        text=True,
    )
    lines = out.splitlines()
    assert any(line.startswith("anyio==") for line in lines)
    assert any(line.startswith("certifi==") for line in lines)
    assert not any(line.startswith("pip==") for line in lines)
