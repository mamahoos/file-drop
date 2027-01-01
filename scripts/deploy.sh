#!/usr/bin/env bash
set -euo pipefail
# Package sources for a server that already runs infra-postgres + infra-traefik.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
ZIP_NAME="file-drop-deploy-$(date +%Y%m%d-%H%M).zip"
zip -r "$ZIP_NAME" . \
  -x "*.pyc" -x "*__pycache__*" -x ".git/*" -x ".venv/*" -x "test.db" \
  -x "*.zip" -x "uploads/*" -x "logs/*" -x ".pytest_cache/*" -x "graphify-out/*"
echo "Package: $ZIP_NAME"
echo "On the server: fill .env from .env.example, ./scripts/bootstrap-db.sh, then"
echo "docker compose -f compose.yaml -f compose.prod.yaml up -d --build"
