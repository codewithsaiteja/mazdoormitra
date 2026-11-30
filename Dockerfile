FROM node:20-bookworm-slim AS base

WORKDIR /app

# OpenSSL is required by Prisma Client on Debian slim; curl is used for container healthchecks
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*

# Install dependencies cleanly
COPY package.json package-lock.json ./
RUN npm ci

# Generate Prisma Client for Debian/Linux target
COPY prisma ./prisma
RUN npx prisma generate

# Copy application source and configuration
COPY next.config.js postcss.config.js tailwind.config.js jsconfig.json ./
COPY public ./public
COPY src ./src
COPY docker-entrypoint.sh ./docker-entrypoint.sh

# Normalize line endings in case built from Windows host and set executable bit
RUN sed -i 's/\r$//' /app/docker-entrypoint.sh && chmod +x /app/docker-entrypoint.sh

# Build Next.js production bundle (does not require external API keys or real .env)
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
RUN DATABASE_URL="file:/tmp/build.db" npm run build && rm -f /tmp/build.db*

RUN mkdir -p /app/data

EXPOSE 3000

ENV HOSTNAME="0.0.0.0"
ENV PORT="3000"
ENV COOKIE_SECURE="false"
ENV DATABASE_URL="file:/app/data/dev.db"
ENV ALLOW_DEV_SEED="false"

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1

ENTRYPOINT ["./docker-entrypoint.sh"]
