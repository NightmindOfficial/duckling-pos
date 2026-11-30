# syntax=docker/dockerfile:1
FROM --platform=$BUILDPLATFORM ghcr.io/cirruslabs/flutter:3.38.3 AS operations
WORKDIR /build/apps/operations
COPY apps/operations/pubspec.yaml apps/operations/pubspec.lock ./
RUN flutter pub get
COPY apps/operations/ ./
RUN flutter build web --release --base-href /operations/ --no-web-resources-cdn --pwa-strategy=none

FROM node:26-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY apps/server/package.json apps/server/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm run source
COPY --from=operations /build/apps/operations/build/web apps/operations/build/web
RUN npm prune --omit=dev --no-audit --no-fund

FROM node:26-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DATA_DIR=/data COOKIE_SECURE=true SOURCE_URL=/source.zip
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/apps/server ./apps/server
COPY --from=build --chown=node:node /app/apps/web/dist ./apps/web/dist
COPY --from=build --chown=node:node /app/apps/operations/build/web ./apps/operations/build/web
COPY --from=build --chown=node:node /app/packages/contracts ./packages/contracts
COPY --from=build --chown=node:node /app/dist/source.zip ./dist/source.zip
RUN mkdir /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","apps/server/dist/index.js"]
