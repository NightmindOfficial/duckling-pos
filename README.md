# Duckling POS

**Good coffee. Better company.**

A self-hosted café ordering system: a Flutter/BLoC POS, kitchen board and pickup display, plus a React guest shop and administration. One café, one preparation queue, one SQLite database. No cloud account required.

**1.0.0-rc.5 · AGPL-3.0-only.** This is a web release candidate. Native Android/iOS, payment processing, fiscal cash-register functions and thermal printing are future work.

## Included

- Touch POS with optional default selections, notes, saved drafts and printable order confirmations.
- Live kitchen board, estimated preparation countdowns, action-specific sounds and conflict-safe status actions.
- Read-only pickup display with single-use device pairing and fullscreen mode.
- Mobile guest shop with invitations, checkout and private live tracking.
- Admin for categories, products, options, images, availability, prices, team, invitations, history, settings and backups.
- Docker Compose, Caddy HTTPS, SQLite WAL, persistent storage and locked offline restore.
- Neutral default branding, SVG/raster logos, accent colours, configurable receipts and pickup display.
- Opening hours with day groups, manual/automatic/closed periods, PIN login and guest order editing.
- Drag-and-drop menu ordering, lazy-loaded history and automatic reconnect dialogs that preserve input.
- German and English UI. Free ordering and manual guest acceptance are the defaults.

![Duckling Flutter POS on a tablet](docs/screenshots/pos-tablet.png)

[Guest shop](docs/screenshots/shop-desktop.png) · [Mobile shop](docs/screenshots/shop-mobile.png) · [Kitchen](docs/screenshots/kitchen-desktop.png) · [Pickup display](docs/screenshots/pickup-desktop.png) · [Administration](docs/screenshots/admin-team.png)

## Local Docker evaluation

```sh
docker compose -f compose.local.yaml up -d --build
docker compose -f compose.local.yaml logs app
```

Open [localhost:8080](http://localhost:8080). Create an owner using the one-time code printed by the server. No default account/password is shipped. A small starter menu is installed and can be edited or archived.

For an Internet-facing installation, follow the [operations guide](docs/operations.md). The production Compose file exposes Caddy and keeps the app on the private container network.

## Develop from source

Use Node.js 26 LTS (Node 22.20+ also works for development), npm, and Flutter 3.38.3 / Dart 3.10.1 or a compatible stable SDK.

```sh
npm ci
npm run build -w @duckling/contracts
cd apps/operations
flutter pub get
flutter build web --release --base-href /operations/ --no-web-resources-cdn --pwa-strategy=none
cd ../..
npm run dev
```

Open [localhost:5173](http://localhost:5173), with the POS at `/operations/`. Vite proxies the API, health checks and built Flutter app to the backend on port 3000. Flutter changes require another web build. React/backend development reloads automatically. Copy `.env.example` to `.env` for configuration.

For a single-server build, run `npm run build` and `npm run source`, set `PUBLIC_ORIGIN=http://localhost:3000` and `COOKIE_SECURE=false` in `.env`, then `npm start`. Runtime data defaults to the ignored `data` directory.

## Checks

```sh
npm run check
npm test
npm run contracts
dart format apps/operations/lib/core/generated
cd apps/operations
flutter analyze
flutter test
cd ../..
npm run build
npx playwright install chromium
npm run test:e2e
npm run release:check
```

End-to-end tests use an isolated server/database and cover invitations, checkout, lost responses, draft recovery, mobile layout, Flutter preparation, pickup and printing. Set `PLAYWRIGHT_CHANNEL=msedge` to use an installed Edge browser. Generated contracts and Dart DTOs are committed and checked for drift in CI.

## Repository

| Area                 | Responsibility                                                          |
| -------------------- | ----------------------------------------------------------------------- |
| `apps/server`        | Fastify API, authentication, SQLite, order rules, audit, backup/restore |
| `apps/web`           | React shop, tracking, confirmations and administration                  |
| `apps/operations`    | Flutter/BLoC POS, kitchen and pickup display                            |
| `packages/contracts` | TypeBox contracts, TypeScript client, generated OpenAPI/Dart DTOs       |

Personal café artwork: [full Duckling logo](docs/branding/duckling-coffee-and-company.svg) · [duck symbol](docs/branding/duckling-symbol.svg). Upload these optional assets in **Settings → Business details**.

Read the [customization guide](docs/customization.md), [architecture](docs/architecture.md), [operations guide](docs/operations.md), [verification report](docs/verification.md), [performance measurements](docs/performance.md), [contribution guide](CONTRIBUTING.md) and [security policy](SECURITY.md). All components share one semantic product version. Public API v1 lives under `/api/v1`.

## License

[GNU AGPL version 3](LICENSE). Corresponding source is available at `/source.zip`. Rebuild that archive after source modifications, or set `SOURCE_URL` to the complete source of the exact running version. Dependency notices remain with distributed packages; Flutter includes its generated notices.
