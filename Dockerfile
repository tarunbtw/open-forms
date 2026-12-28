FROM node:24-bookworm-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/

FROM base AS api
RUN npm ci --omit=dev -w apps/api -w packages/shared --no-audit --no-fund
COPY packages/shared/src packages/shared/src
COPY apps/api/src apps/api/src
COPY apps/api/drizzle apps/api/drizzle
WORKDIR /app/apps/api
USER node
CMD ["node", "--import", "tsx", "src/index.ts"]

FROM base AS frontend
RUN npm ci -w apps/web -w packages/shared --no-audit --no-fund
COPY packages/shared/src packages/shared/src
COPY apps/web apps/web
COPY LICENSE ./LICENSE
ARG VITE_OPERATOR_NAME
ARG VITE_CONTACT_EMAIL
ARG VITE_PRIVACY_DETAILS
ARG APP_URL=http://127.0.0.1:8080
RUN VITE_API_URL="$APP_URL" npm run build:web

FROM caddy:2-alpine AS web
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=frontend /app/apps/web/dist /srv
