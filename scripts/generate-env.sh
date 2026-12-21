#!/usr/bin/env bash
set -euo pipefail

ENV_FILE="${1:-.env}"

if [ -f "${ENV_FILE}" ]; then
  echo "Error: ${ENV_FILE} already exists. Refusing to overwrite existing credentials." >&2
  exit 1
fi

rand_hex() {
  openssl rand -hex "$1"
}

POSTGRES_PASSWORD="$(rand_hex 20)"
SECRET_KEY="$(rand_hex 32)"
ADMIN_PASSWORD="Lab-$(rand_hex 8)!"

cat > "${ENV_FILE}" <<EOF
ENVIRONMENT=production
APP_PORT=8080

POSTGRES_DB=labvault
POSTGRES_USER=labvault
POSTGRES_PASSWORD=${POSTGRES_PASSWORD}

SECRET_KEY=${SECRET_KEY}
ACCESS_TOKEN_EXPIRE_MINUTES=720

ENABLE_API_DOCS=false
SHOW_DEMO_LOGIN_HINTS=false
UVICORN_WORKERS=2
CORS_ORIGINS=

AUTO_BOOTSTRAP_ADMIN=false
ADMIN_USERNAME=admin
ADMIN_EMAIL=admin@labvault.local
ADMIN_FULL_NAME="System Administrator"
ADMIN_PASSWORD=

SEED_DEMO_DATA=false
VITE_API_BASE_URL=/api/v1
EOF

chmod 600 "${ENV_FILE}"
echo "Created ${ENV_FILE} with generated production secrets."
echo "Initial admin login: admin / ${ADMIN_PASSWORD}"
echo "Start the stack with: docker compose up --build -d"
