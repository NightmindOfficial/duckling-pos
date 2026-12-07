# syntax=docker/dockerfile:1
ARG OPERATIONS_BUILD=source
ARG FLUTTER_BUILD_PLATFORM=linux/amd64
FROM --platform=$FLUTTER_BUILD_PLATFORM ubuntu:24.04 AS operations-source
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl git unzip zip xz-utils libglu1-mesa libatomic1 && rm -rf /var/lib/apt/lists/*
# Official SDK archive, pinned and verified. Only the build stage needs x64;
# runtime images remain native on both amd64 and arm64.
RUN curl --fail --location --retry 3 https://storage.googleapis.com/flutter_infra_release/releases/stable/linux/flutter_linux_3.50.1-stable.tar.xz -o /tmp/flutter.tar.xz \
    && echo '4ad17fc8462fbcef2ba19ff4a78c0a16b7147fde1add8578e267ea62cdb92678  /tmp/flutter.tar.xz' | sha256sum --check \
    && tar -xJf /tmp/flutter.tar.xz -C /opt && rm /tmp/flutter.tar.xz \
    && git config --global --add safe.directory /opt/flutter
ENV PATH="/opt/flutter/bin:${PATH}"
WORKDIR /build/apps/operations
COPY apps/operations/pubspec.yaml apps/operations/pubspec.lock ./
RUN flutter pub get --enforce-lockfile
COPY apps/operations/ ./
RUN flutter build web --release --base-href /operations/ --no-web-resources-cdn --pwa-strategy=none
RUN cp -a build/web /web

# CI builds Flutter once, then tests this exact web artifact on both CPU architectures.
FROM scratch AS operations-prebuilt
COPY apps/operations/build/web /web
FROM operations-${OPERATIONS_BUILD} AS operations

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
COPY --from=operations /web apps/operations/build/web
RUN npm prune --omit=dev --no-audit --no-fund

FROM node:26-bookworm-slim AS runtime
ARG PRODUCT_VERSION=development
ARG VCS_REF=local
ARG SOURCE_REPOSITORY
LABEL org.opencontainers.image.title="Duckling POS" \
      org.opencontainers.image.description="Self-hosted cafe ordering, POS, kitchen and pickup display" \
      org.opencontainers.image.licenses="LicenseRef-Duckling-POS-1.0" \
      org.opencontainers.image.version=$PRODUCT_VERSION \
      org.opencontainers.image.revision=$VCS_REF \
      org.opencontainers.image.source=$SOURCE_REPOSITORY
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 DATA_DIR=/data COOKIE_SECURE=true SOURCE_URL=/source.zip
ENV DUCKLING_DISTRIBUTION=docker DUCKLING_IMAGE_REPOSITORY=$SOURCE_REPOSITORY
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/package.json ./package.json
COPY --from=build --chown=node:node /app/LICENSE /app/NOTICE ./
COPY --from=build --chown=node:node /app/apps/server/dist ./apps/server/dist
COPY --from=build --chown=node:node /app/apps/server/migrations ./apps/server/migrations
COPY --from=build --chown=node:node /app/apps/server/resources ./apps/server/resources
COPY --from=build --chown=node:node /app/apps/server/package.json ./apps/server/package.json
COPY --from=build --chown=node:node /app/apps/web/dist ./apps/web/dist
COPY --from=build --chown=node:node /app/apps/operations/build/web ./apps/operations/build/web
COPY --from=build --chown=node:node /app/packages/contracts ./packages/contracts
COPY --from=build --chown=node:node /app/dist/source.zip ./dist/source.zip
COPY --from=build --chown=node:node /app/scripts/release/common.mjs ./scripts/release/common.mjs
RUN mkdir /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=30s --retries=5 CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","apps/server/dist/index.js"]
