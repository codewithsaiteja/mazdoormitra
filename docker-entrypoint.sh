#!/bin/sh
set -e

mkdir -p /app/data

if [ -z "$DATABASE_URL" ]; then
  export DATABASE_URL="file:/app/data/dev.db"
fi

# Persist a container-local session secret across restarts if AUTH_SECRET wasn't supplied
if [ -z "$AUTH_SECRET" ] || [ ${#AUTH_SECRET} -lt 16 ]; then
  SECRET_FILE="/app/data/.auth_secret"
  if [ ! -f "$SECRET_FILE" ]; then
    node -e "console.log(require('crypto').randomBytes(32).toString('hex'))" > "$SECRET_FILE"
    chmod 600 "$SECRET_FILE"
  fi
  export AUTH_SECRET="$(cat "$SECRET_FILE")"
  echo "[entrypoint] AUTH_SECRET not provided; loaded persistent container secret from $SECRET_FILE"
fi

echo "[entrypoint] Ensuring Prisma schema is applied cleanly..."
npx prisma db push --skip-generate --accept-data-loss=false >/dev/null 2>&1 || npx prisma db push --skip-generate

if [ "${SEED_SAMPLE_ON_EMPTY:-true}" = "true" ]; then
  echo "[entrypoint] Checking if database needs initial sample data (non-destructive)..."
  node -e "import('./src/lib/seed.js').then(m => m.seedSampleDataIfEmpty()).then(r => console.log('[entrypoint] Seed check:', JSON.stringify(r)))"
fi

echo "[entrypoint] Starting MazdoorMitra on 0.0.0.0:${PORT:-3000}..."
exec npx next start -H 0.0.0.0 -p "${PORT:-3000}"
