<div align="center">

# Duckling POS

**Take the order. Make the coffee. Call the number.**

A source-available ordering system for cafes and home coffee bars.
Self-hosted, touch-friendly and ready for your own branding.

[![License: Source-available](https://img.shields.io/badge/license-Source--available-176b53)](LICENSE)
[![Version](https://img.shields.io/badge/version-1.0.0-176b53)](CHANGELOG.md)
[![Docker](https://img.shields.io/badge/Docker-amd64%20%7C%20arm64-2496ED?logo=docker&logoColor=white)](docs/operations.md)
[![Flutter](https://img.shields.io/badge/Operations-Flutter%20%2F%20BLoC-02569B?logo=flutter)](apps/operations)

[**Get started**](#get-started) · [**Documentation**](#documentation) · [**Releases**](docs/RELEASING.md) · [**Contribute**](CONTRIBUTING.md)

</div>

![Touch POS with an example cafe menu](docs/screenshots/pos-tablet.png)

_Screenshots use example data. The application ships with neutral, configurable branding._

## One Order, Every Screen

| Take orders                                           | Prepare and hand over                                       | Run your cafe                                          |
| ----------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------ |
| Touch POS with product options, notes and saved carts | Live kitchen queue, preparation estimates and action sounds | Products, categories, availability and opening hours   |
| Guest shop with invitations and a complete checkout   | Private tracking and a paired pickup display                | Team accounts, PIN login, branding and order history   |
| Editable pending orders and printable confirmations   | Concurrent-action protection and reconnect recovery         | Configurable receipts, backups and offline restoration |

One installation serves one cafe/preparation queue. SQLite stores your data in a persistent Docker volume; all interfaces are served from the same origin. No cloud account required.

[Guest shop](docs/screenshots/shop-desktop.png) · [Mobile](docs/screenshots/shop-mobile.png) · [Kitchen](docs/screenshots/kitchen-desktop.png) · [Pickup](docs/screenshots/pickup-desktop.png) · [Administration](docs/screenshots/admin-team.png)

## Get Started

1. Open this repository's **Releases** page. Download the **deployment ZIP**, or just **compose.local.yaml** and **env.example** for local evaluation. Published downloads already contain the correct GHCR image address. No Git checkout, Node, Flutter or local build is needed.
2. Keep the files in one permanent project folder. Copy `env.example` (or `.env.example` from the ZIP) to `.env` **once**. For local evaluation:

   ```sh
   docker compose -f compose.local.yaml up -d --wait
   docker compose -f compose.local.yaml logs app
   ```

3. Open [localhost:8080](http://localhost:8080). Use the setup code from the logs to create your owner account. Edit the starter menu, create a guest invitation and open `/operations/` on the POS.
4. For cafe devices and public access, use the included HTTPS/Caddy deployment. Follow the [hosting guide](docs/operations.md) for DNS, TLS, volumes, backups and your first update.

**Updates:** finish orders, make a backup, then pull/redeploy in your Docker management UI, or run:

```sh
docker compose -f compose.local.yaml pull
docker compose -f compose.local.yaml up -d --wait
```

Keep your project name, data volume and `.env`. An optional [guarded host updater](docs/operations.md#guarded-linux-host-updater) also checks the version, refuses open orders and creates a backup before installing. Updates are manual unless you explicitly schedule that script.

### Requirements and Current Scope

- Docker Engine/Desktop with Compose v2; published Linux images for **amd64 and arm64**.
- A current browser. Local HTTP evaluation binds only to `127.0.0.1`; shared cafe devices use HTTPS with a trusted certificate.
- **1.0.0** is the first stable release. Its deployment downloads follow the `stable` image channel; prereleases use `preview`. Exact version tags are also available. Existing preview installations must deliberately switch their Compose image to `stable` to follow stable updates.
- German and English interfaces. Free ordering and manual guest acceptance are the defaults.
- This release runs in the browser. Native Android/iOS, payment processing, fiscal cash-register functions and thermal printers are future work. Printed documents are order confirmations.

Registry images become available after the first successful `release` publication and public GHCR package setup. Source checkout Compose files intentionally contain an `OWNER/REPOSITORY` placeholder; install from published downloads or build from source.

## Develop from Source

Use Node.js 26 LTS (22.20+ works locally), npm, and Flutter 3.38.3 / Dart 3.10.1:

```sh
npm ci
npm run build -w @duckling/contracts
cd apps/operations
flutter pub get
flutter build web --release --base-href /operations/ --no-web-resources-cdn --pwa-strategy=none
cd ../..
npm run dev
```

Open [localhost:5173](http://localhost:5173). Vite proxies the API and compiled Flutter app. React/backend reload automatically; rebuild Flutter after its source changes. Root `.env.example` is for source development; `deploy/.env.example` is for Docker hosting.

Build the whole container locally with:

```sh
docker compose -f compose.local.yaml -f compose.build.yaml up -d --build --wait
```

For a single Node process, build Flutter as above, run `npm run build && npm run source`, set `PUBLIC_ORIGIN=http://localhost:3000` and `COOKIE_SECURE=false` in `.env`, then `npm start`. Runtime data defaults to the ignored `data` folder.

## Documentation

| Topic                                            | Guide                                                                      |
| ------------------------------------------------ | -------------------------------------------------------------------------- |
| Installation, Docker updates and recovery        | [Hosting and operations](docs/operations.md)                               |
| Branding, opening hours and receipt options      | [Customization](docs/customization.md)                                     |
| Versions, CI gate, packages and release recovery | [Releasing](docs/RELEASING.md)                                             |
| BLoC, contracts, data and security boundaries    | [Architecture](docs/architecture.md)                                       |
| Application acceptance and performance           | [Verification](docs/verification.md) · [Measurements](docs/performance.md) |
| Release infrastructure checks                    | [Infrastructure verification](docs/repository-verification.md)             |
| Development, tests and contribution conventions  | [Contributing](CONTRIBUTING.md)                                            |
| Vulnerability reports                            | [Security policy](SECURITY.md)                                             |

| Area                 | Responsibility                                                      |
| -------------------- | ------------------------------------------------------------------- |
| `apps/server`        | Fastify API, authentication, SQLite, order rules and backup/restore |
| `apps/web`           | Guest shop, tracking, confirmations and administration              |
| `apps/operations`    | Flutter/BLoC POS, kitchen and pickup display                        |
| `packages/contracts` | Contracts, client, generated OpenAPI and Dart DTOs                  |
| `scripts/release`    | Version validation, packaging, integrity checks and publication     |
| `deploy`             | Docker environment, HTTPS proxy and host updater                    |

## License

[Duckling POS Source-Available License 1.0](LICENSE). Unmodified self-hosting for your own personal or business operations is permitted, including normal configuration and branding. Code changes, reuse in other projects, redistribution and hosting for other organizations require prior written permission. This is not an open-source license. Source is available on GitHub and bundled at `/source.zip`; the running installation serves its terms at `/license.txt` and credits at `/notice.txt`.

GitHub's applicable public viewing/forking rights, non-waivable statutory rights, earlier license grants (including AGPL for earlier copies) and third-party licenses remain unaffected. See [NOTICE](NOTICE). Contact the maintainer through [nightmind.dev](https://nightmind.dev) for additional permissions.
