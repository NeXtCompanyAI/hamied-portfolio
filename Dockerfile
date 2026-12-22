# syntax=docker/dockerfile:1

# ---- Build stage: compile the static site with the Node toolchain ----
FROM node:22-alpine AS build
WORKDIR /app

# Dependencies first, so the npm layer is reused while only the source changes.
# No lockfile is committed yet, so the install is driven by package.json; once a
# lockfile is present the same step switches to `npm ci` for a reproducible tree.
COPY package*.json ./
RUN if [ -f package-lock.json ]; then \
      npm ci --no-audit --no-fund; \
    else \
      npm install --no-audit --no-fund; \
    fi

COPY . .

# `npm run build` runs `generate:og` first, which writes public/og-image.png, so the
# social preview image is part of the bundle without being committed to the repository.
RUN npm run build

# ---- Runtime stage: serve dist/ from an unprivileged nginx ----
FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime

COPY --from=build /app/dist /usr/share/nginx/html
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/security-headers.conf /etc/nginx/security-headers.conf

# The base image already runs as uid 101 (non-root); stated explicitly here.
USER 101

EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
