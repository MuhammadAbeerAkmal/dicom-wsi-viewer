# Stage 1: build the React app into plain HTML, CSS and JavaScript files
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: serve those files with nginx, which also passes /api on to the api.
# The unprivileged image runs nginx as a normal user, not as root
FROM nginxinc/nginx-unprivileged:1.30-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
