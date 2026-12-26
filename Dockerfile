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
