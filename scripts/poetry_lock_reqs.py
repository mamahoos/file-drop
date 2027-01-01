#!/usr/bin/env python3
"""Emit poetry.lock packages as pip requirements (name==version)."""

from __future__ import annotations

import sys
import tomllib
from pathlib import Path


def packages(lock: Path) -> list[str]:
    data = tomllib.loads(lock.read_text())
    rows: list[str] = []
    for pkg in data.get("package", []):
        name = pkg.get("name")
        ver = pkg.get("version")
        if name and ver:
            rows.append(f"{name}=={ver}")
    return sorted(rows)


def main() -> None:
    lock = Path(sys.argv[1] if len(sys.argv) > 1 else "poetry.lock")
    sys.stdout.write("\n".join(packages(lock)) + "\n")


if __name__ == "__main__":
    main()
