#!/usr/bin/env bash
set -euo pipefail

# Safely reset LabVault back to a fresh first-time installation state.
# Always takes a full gzipped PostgreSQL backup BEFORE truncating tables.

if [ "${1:-}" != "--confirm-reset" ]; then
  echo "WARNING: This will back up and then WIPE ALL LabVault records (users, fridges, boxes, samples, logs)."
  echo "The application will return to the First-Time Administrator Setup Wizard."
  printf "Type 'RESET LABVAULT' to proceed: "
  read -r reply
  if [ "${reply}" != "RESET LABVAULT" ]; then
    echo "Aborted. No changes were made."
    exit 1
  fi
fi

echo "1/3 Backing up current PostgreSQL database..."
./scripts/backup-db.sh ./backups

DB_NAME="$(grep -E '^POSTGRES_DB=' .env 2>/dev/null | tail -n1 | cut -d'=' -f2- | sed 's/^"//; s/"$//' || echo labvault)"
DB_USER="$(grep -E '^POSTGRES_USER=' .env 2>/dev/null | tail -n1 | cut -d'=' -f2- | sed 's/^"//; s/"$//' || echo labvault)"
DB_NAME="${DB_NAME:-labvault}"
DB_USER="${DB_USER:-labvault}"

echo "2/3 Truncating application tables..."
docker compose exec -T db psql -U "${DB_USER}" -d "${DB_NAME}" -v ON_ERROR_STOP=1 <<'SQL'
TRUNCATE TABLE
  activity_logs,
  sample_batches,
  box_responsibilities,
  boxes,
  trays,
  units,
  fridges,
  users,
  app_settings
RESTART IDENTITY CASCADE;
SQL

echo "3/3 Done! Open http://localhost:${APP_PORT:-8080} to launch the First-Time Setup Wizard."
