#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${1:-./backups}"
mkdir -p "${BACKUP_DIR}"

read_env_val() {
  local key="$1"
  local fallback="$2"
  if [ -f .env ]; then
    local val
    val="$(grep -E "^${key}=" .env | tail -n 1 | cut -d'=' -f2- | sed 's/^"//; s/"$//' | sed "s/^'//; s/'$//")"
    if [ -n "${val}" ]; then
      echo "${val}"
      return
    fi
  fi
  echo "${fallback}"
}

DB_NAME="$(read_env_val POSTGRES_DB labvault)"
DB_USER="$(read_env_val POSTGRES_USER labvault)"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/labvault_${TIMESTAMP}.sql.gz"

docker compose exec -T db pg_dump -U "${DB_USER}" "${DB_NAME}" | gzip > "${OUT_FILE}"
echo "Backup saved to ${OUT_FILE}"
