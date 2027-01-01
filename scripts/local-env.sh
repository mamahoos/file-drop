#!/bin/sh
# Write a fail-closed .env for the laptop stack (http://files.localhost).
# Does not overwrite a file that already looks real.
set -eu
ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

need_write=0
if [ ! -f .env ]; then
  need_write=1
elif grep -Eqi 'change-me|CHANGE_ME|GK1234567890abcdef12|replace-with-secret-access-key' .env; then
  need_write=1
  cp .env ".env.bak.$(date +%s)"
  echo "existing .env still has placeholders; wrote a backup and replacing it"
fi

if [ "$need_write" -eq 0 ]; then
  echo "using existing .env"
  exit 0
fi

SECRET_KEY="$(openssl rand -hex 32)"
BOOTSTRAP_PASSWORD="$(openssl rand -base64 18 | tr -d '/+=')"
POSTGRES_PASSWORD="$(openssl rand -hex 12)"
S3_ACCESS_KEY="GK$(openssl rand -hex 12)"
S3_SECRET_KEY="$(openssl rand -hex 32)"

cat > .env <<EOF
BASE_URL=http://files.localhost
TRAEFIK_HOST=files.localhost
TRUST_PROXY=true

UPLOAD_DIR=uploads
STORAGE_BACKEND=s3
S3_ENDPOINT=http://garage:3900
S3_REGION=garage
S3_BUCKET=fus-uploads
S3_ACCESS_KEY=${S3_ACCESS_KEY}
S3_SECRET_KEY=${S3_SECRET_KEY}

SECRET_KEY=${SECRET_KEY}
ACCESS_TOKEN_EXPIRE_MINUTES=60
BCRYPT_ROUNDS=12

POSTGRES_HOST=db
POSTGRES_PORT=5432
POSTGRES_USER=fus
POSTGRES_PASSWORD=${POSTGRES_PASSWORD}
POSTGRES_DB=fus

REDIS_HOST=redis
REDIS_PORT=6379
REDIS_DB=0

BOOTSTRAP_USERNAME=admin
BOOTSTRAP_PASSWORD=${BOOTSTRAP_PASSWORD}
EOF

chmod 600 .env
echo "wrote .env for http://files.localhost"
echo "bootstrap user=admin password=${BOOTSTRAP_PASSWORD}"
