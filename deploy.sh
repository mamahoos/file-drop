#!/usr/bin/env bash
set -euo pipefail
# Package sources for a server that already runs infra-postgres + infra-traefik.
cd "$(dirname "$0")"
ZIP_NAME="fast-upload-service-deploy-$(date +%Y%m%d-%H%M).zip"
zip -r "$ZIP_NAME" . \
  -x "*.pyc" -x "*__pycache__*" -x ".git/*" -x ".venv/*" -x "test.db" \
  -x "*.zip" -x "uploads/*" -x "logs/*" -x ".pytest_cache/*"
echo "Package: $ZIP_NAME"
echo "On the server: fill .env, ./scripts/bootstrap-db.sh, then"
echo "docker compose -f compose.infra.yml -f compose.yaml up -d --build"
