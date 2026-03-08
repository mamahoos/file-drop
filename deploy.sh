#!/bin/bash
# ==========================================
#  BUILD & PACKAGE FOR SERVER DEPLOYMENT
# ==========================================

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PROJECT="fast-upload-service"
ZIP_NAME="${PROJECT}-deploy-$(date +%Y%m%d-%H%M).zip"

echo ">>> Building Docker image..."
docker compose -f compose.deploy.yaml build

echo ">>> Creating deployment package..."
zip -r "$ZIP_NAME" . \
  -x "*.pyc" \
  -x "*__pycache__*" \
  -x ".git/*" \
  -x ".venv/*" \
  -x "*.venv/*" \
  -x "test.db" \
  -x "*.coverage" \
  -x "htmlcov/*" \
  -x ".pytest_cache/*" \
  -x "*.zip" \
  -x "uploads/*" \
  -x "logs/*"

echo ""
echo ">>> Done! Package: $(pwd)/$ZIP_NAME"
echo ""
echo ">>> Deploy on server:"
echo "   1. scp $ZIP_NAME debian@185.226.118.175:~/"
echo "   2. ssh debian@185.226.118.175"
echo "   3. unzip $ZIP_NAME -d $PROJECT && cd $PROJECT"
echo "   4. docker compose -f compose.deploy.yaml up -d"
echo ""
