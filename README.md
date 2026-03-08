# Fast Upload Service

Production-ready file upload/download service with Admin Panel, built with FastAPI, PostgreSQL, Redis, and Docker.

## Features

- **User Roles:** Developer (God Mode), Superuser (Admin), User with quotas
- **File Management:** Upload, download, link expiration, password protection
- **Security:** JWT auth, rate limiting (Redis), IP blocking, Nginx reverse proxy
- **Admin Panel:** Analytics, user management, dynamic settings

## Quick Start

### Docker Compose (Recommended)

```bash
cp .env.example .env
# Edit .env with your SECRET_KEY and credentials
docker compose up -d
```

Then run migrations and create initial admin:

```bash
docker compose exec app alembic upgrade head
# Register first user via API: POST /api/auth/register
```

### Local Development

```bash
poetry install
cp .env.example .env
# Ensure PostgreSQL and Redis are running
poetry run poe migrate
poetry run poe dev
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | / | Upload form (login required for upload) |
| POST | /api/auth/login | Get JWT token |
| POST | /api/auth/register | Register user |
| POST | /upload | Upload file (Bearer token) |
| GET | /files/{token} | Download file (public) |
| GET | /api/admin/analytics | Admin analytics |
| POST | /api/admin/users | Create user |

## Project Structure

```
app/
├── config/       # Configuration (base, postgres, redis, security)
├── core/         # App factory, deps, security, middleware
├── database/     # Models, connection, migrations
├── repositories/ # Data access layer
├── routers/      # API routes (auth, files, admin)
├── schemas/      # Pydantic schemas
├── services/     # Business logic
├── static/
└── templates/
```

## Tasks (poe)

- `poe dev` - Run uvicorn with reload
- `poe test` - Run pytest
- `poe migrate` - Apply Alembic migrations
- `poe makemigrations "message"` - Create migration
- `poe lint` - Ruff check
- `poe format` - Ruff format
