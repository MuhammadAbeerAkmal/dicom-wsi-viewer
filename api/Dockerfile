# Built from the repo root (see compose.yaml), because the pnpm lock file is there
FROM node:24-alpine AS base
# Corepack installs the pnpm version named in the root package.json
RUN corepack enable
WORKDIR /repo

# Stage 1: compile TypeScript into JavaScript, then collect the api with
# only its runtime libraries into /app
FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY api/package.json api/
RUN pnpm install --frozen-lockfile --filter api
COPY api/tsconfig.json api/
COPY api/src api/src
RUN pnpm --filter api build
RUN pnpm --filter api deploy --prod /app

# Stage 2: run only the compiled JavaScript, with the libraries the api needs
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app .
USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
