# ==========================================
#  MULTI-STAGE DOCKERFILE
#  Stage 1: Builder (Python 3.13)
#  Stage 2: Runtime (Python 3.13-slim)
# ==========================================

# Stage 1: Builder
FROM python:3.13 AS builder

WORKDIR /app

RUN pip install --no-cache-dir --break-system-packages "poetry==2.5.3"

COPY pyproject.toml poetry.lock ./
# Laptop builds pass --build-arg PYPI_SOURCE=pypi when the Runflare mirror is unreachable.
ARG PYPI_SOURCE=runflare
RUN if [ "$PYPI_SOURCE" = "pypi" ]; then \
      sed -i 's|https://mirror-pypi.runflare.com/simple|https://pypi.org/simple|g' pyproject.toml poetry.lock && \
      poetry lock; \
    fi && \
    poetry config virtualenvs.create false && \
    poetry install --no-interaction --no-ansi --no-root

# Stage 2: Runtime
FROM python:3.13-slim

WORKDIR /app

# Copy installed packages from builder
COPY --from=builder /usr/local/lib/python3.13/site-packages /usr/local/lib/python3.13/site-packages
COPY --from=builder /usr/local/bin/uvicorn /usr/local/bin/uvicorn
COPY --from=builder /usr/local/bin/alembic /usr/local/bin/alembic

# Create non-root user
RUN useradd --create-home --shell /bin/bash appuser

# Copy application
COPY --chown=appuser:appuser app ./app
COPY --chown=appuser:appuser alembic.ini pyproject.toml .
COPY --chown=appuser:appuser entrypoint.sh .

# Create directories
RUN mkdir -p /app/uploads /app/logs && \
    chmod +x /app/entrypoint.sh && \
    chown -R appuser:appuser /app

USER appuser

ENV PYTHONUNBUFFERED=1
ENV PYTHONPATH=/app
LABEL org.opencontainers.image.source="https://github.com/mamahoos/file-drop"
LABEL org.opencontainers.image.title="file-drop"

EXPOSE 8000

ENTRYPOINT ["/app/entrypoint.sh"]
