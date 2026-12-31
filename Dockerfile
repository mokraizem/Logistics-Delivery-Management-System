FROM node:26.15.1-bookworm-slim AS dev
RUN npm install --global pnpm@12.31.0
WORKDIR /app
RUN chown node:node /app
USER node
COPY --chown=node:node package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY --chown=node:node . .
EXPOSE 5173
CMD ["pnpm", "dev"]

FROM mcr.microsoft.com/playwright:v1.66.1-noble AS e2e
WORKDIR /app
COPY --from=dev /app .
CMD ["node_modules/.bin/playwright", "test"]

# ---- For a real server: see compose.production.yaml ----

FROM dev AS build
RUN pnpm build

FROM caddy:2-alpine AS site
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv

FROM node:26.15.1-alpine AS server
# pg_dump, for the daily copy of the online database: api/backup.ts
RUN apk add --no-cache postgresql18-client && npm install --global pnpm@12.31.0
WORKDIR /app
RUN chown node:node /app
USER node
ENV NODE_ENV=production
COPY --chown=node:node package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod
# Only what the server reads, so accounts.txt can never end up in here.
COPY --chown=node:node api ./api
COPY --chown=node:node shared ./shared
COPY --chown=node:node web/board ./web/board
CMD ["node", "api/start.ts"]
