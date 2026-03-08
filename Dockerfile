# ==========================================
#  MULTI-STAGE DOCKERFILE
#  Stage 1: Builder (Python 3.13)
#  Stage 2: Runtime (Python 3.13-slim)
# ==========================================

# Stage 1: Builder
FROM python:3.13 AS builder

WORKDIR /app

RUN pip install --no-cache-dir --break-system-packages poetry

COPY pyproject.toml poetry.lock ./
RUN poetry config virtualenvs.create false && \
    poetry install --no-interaction --no-ansi --no-root

# Stage 2: Runtime
FROM python:3.13-slim

WORKDIR /app

# Copy installed packages from builder
COPY --from=builder /usr/local/lib/python3.13/site-packages /usr/local/lib/python3.13/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin

# Create non-root user
RUN useradd --create-home --shell /bin/bash appuser

# Copy application
COPY --chown=appuser:appuser app ./app
COPY --chown=appuser:appuser alembic.ini pyproject.toml .
COPY --chown=appuser:appuser entrypoint.sh .

# Create directories
RUN mkdir -p /app/uploads /app/logs && \
    chown -R appuser:appuser /app

USER appuser

ENV PYTHONUNBUFFERED=1
ENV PYTHONPATH=/app

EXPOSE 8000

RUN chmod +x /app/entrypoint.sh

ENTRYPOINT ["/app/entrypoint.sh"]
