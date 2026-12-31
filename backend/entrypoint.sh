#!/usr/bin/env bash
set -euo pipefail

echo "Running database migrations..."
alembic upgrade head

if [ "${AUTO_BOOTSTRAP_ADMIN:-false}" = "true" ]; then
  echo "Bootstrapping administrator account..."
  python -m app.scripts.bootstrap_admin
else
  echo "Skipping CLI admin bootstrap (interactive first-time setup wizard enabled)."
fi

if [ "${SEED_DEMO_DATA:-false}" = "true" ]; then
  echo "Seeding synthetic demo data (idempotent)..."
  python -m app.scripts.seed_demo
fi

WORKERS="${UVICORN_WORKERS:-2}"
FORWARDED_IPS="${FORWARDED_ALLOW_IPS:-*}"

echo "Starting FastAPI production server (${WORKERS} worker(s))..."
exec uvicorn app.main:app \
  --host 0.0.0.0 \
  --port "${PORT:-8000}" \
  --workers "${WORKERS}" \
  --proxy-headers \
  --forwarded-allow-ips "${FORWARDED_IPS}"
