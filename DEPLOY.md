# راهنمای دیپلوی روی سرور

## قبل از دیپلوی

1. **پسورد دیتابیس رو عوض کن** در `.env.prod`:
   ```
   POSTGRES_PASSWORD=یک_پسورد_قوی_و_امن
   ```

2. اگر دامنه داری، `BASE_URL` رو عوض کن:
   ```
   BASE_URL=https://yourdomain.com
   ```

## روش ۱: با ZIP

```bash
# روی سیستم خودت
./deploy.sh

# کپی به سرور
scp fast-upload-service-deploy-*.zip debian@185.226.118.175:~/

# وصل شدن به سرور
ssh debian@185.226.118.175

# روی سرور
unzip fast-upload-service-deploy-*.zip -d fast-upload-service
cd fast-upload-service
docker compose -f compose.deploy.yaml up -d
```

## روش ۲: با rsync

```bash
rsync -avz --exclude '.git' --exclude '.venv' --exclude 'test.db' \
  --exclude '__pycache__' --exclude '*.pyc' \
  . debian@185.226.118.175:~/fast-upload-service/

ssh debian@185.226.118.175 "cd fast-upload-service && docker compose -f compose.deploy.yaml up -d --build"
```

## بعد از دیپلوی

- اپ: http://185.226.118.175
- اولین کاربر: `POST /api/auth/register` با role=superuser

```bash
curl -X POST http://185.226.118.175/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"YOUR_PASS","role":"superuser"}'
```

## لاگ‌ها

```bash
docker compose -f compose.deploy.yaml logs -f app
```
