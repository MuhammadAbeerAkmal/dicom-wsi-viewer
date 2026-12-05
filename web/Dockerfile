# Built from the repo root (see compose.yaml), because the pnpm lock file is there

# Stage 1: build the React app into plain HTML, CSS and JavaScript files
FROM node:24-alpine AS build
# Corepack installs the pnpm version named in the root package.json
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY web/package.json web/
RUN pnpm install --frozen-lockfile --filter web
COPY web web
RUN pnpm --filter web build

# Stage 2: serve those files with nginx, which also passes /api on to the api.
# The unprivileged image runs nginx as a normal user, not as root
FROM nginxinc/nginx-unprivileged:1.30-alpine
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/web/dist /usr/share/nginx/html
EXPOSE 8080
