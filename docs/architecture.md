# Architecture

Duckling has one deployable backend with a SQLite database, React guest/admin pages and a Flutter operations client for web and Android. A deployment represents one café and one preparation queue. There is one backend writer, not one database per device.

```mermaid
flowchart LR
    Guest[React guest shop and tracking] --> Proxy[Caddy HTTPS]
    Admin[React administration] --> Proxy
    Staff[Flutter POS and kitchen · web / Android] --> Proxy
    Display[Flutter pickup display] --> Proxy
    Proxy --> API[Fastify REST and WebSocket]
    API --> DB[(SQLite WAL)]
    API --> Media[Product images and backups]
```

## Boundaries

- `apps/server`: authentication, authorization, catalog, order rules, persistence, backups and serving the built clients.
- `apps/web`: React/TypeScript guest shop, checkout, tracking, printable confirmations and administration.
- `apps/operations`: Flutter/BLoC POS, order acceptance, kitchen board and pickup display, built for web and native Android.
- `packages/contracts`: TypeBox schemas, shared TypeScript types/client, and generated OpenAPI and JSON schemas.

Run `npm run contracts` after changing API schemas. The generator fails on unsupported types and writes typed Dart DTOs. Run `dart format apps/operations/lib/core/generated` before committing generated changes. TypeScript requests use the shared client and schema-derived catalog/checkout types. Dart requests use a typed transport and the generated DTOs.

## Flutter state flow

Widgets send events to `CartBloc` and `KitchenBloc`. The cart owns draft and submission state; the kitchen owns command progress and errors. `SessionCubit` and `DisplayCubit` observe authorized snapshots from `OperationsRepository`. Blocs never depend on other blocs. Repositories and transports have no `BuildContext`; generated DTOs contain no Flutter imports.

`DraftStorage` and conditional HTTP/browser adapters isolate persistence and platform features. Android uses encrypted, server-scoped session storage and a checked server-address flow. Web requests use same-origin HttpOnly cookies. Both targets share repositories, blocs and responsive screens; Android bundles are built locally and are not attached to GitHub releases.

## Order consistency

The server validates product versions, availability, option selections and quantities. It calculates all money using integer minor units. Each order snapshots product and option names and prices. Catalog changes cannot rewrite past orders.

Order creation allocates the pickup code and permanent order number, saves the order, writes audit history and records the idempotency result in one SQLite transaction. Pickup codes may be reused after an order ends; order IDs and permanent references remain distinct. An idempotency key is scoped to the staff user or invitation. Reusing a key with a different payload is rejected. Tracking tokens are derived from a database-held secret and order ID; only their hashes are indexed.

Clients persist the exact checkout payload before sending. An ambiguous network result freezes editing and retries the original key and payload. A definite client error unlocks the draft. A changed menu requires an explicit cart review.

Order state is enforced on the server:

```text
pending → accepted → preparing (optional) → ready → completed
pending → rejected / cancelled
accepted / preparing / ready → cancelled
```

POS orders start accepted. Guest orders start pending unless automatic acceptance is enabled. Guests can cancel while pending, and edit pending orders or an accepted order still in the optional queue. Editing acquires a renewable 60-second SQLite lease. Status transitions reject active leases; acquisition, revision checks, saving and release are transactional. Kitchen accounts can advance or cancel preparation, but cannot accept or reject requests. Status commands compare the expected version, so competing devices cannot silently overwrite one another.

## Realtime and recovery

WebSocket messages are invalidation notifications, never order records. Clients fetch role-filtered state on connection, change notification, focus (React) and every 30 seconds. Flutter queues a second refresh if a notification arrives during a fetch. Dropped sockets retry every ten seconds, subject to the browser retry deadline described below. Clients retain stale data while indicating connection loss and wait for server confirmation of writes.

Each connection is authorized by an HttpOnly session or an individual tracking capability. The pickup API exposes only order ID, number, state and creation time. Tracking strips staff usernames, including lease/edit responses. The tracking capability authorizes its editing catalog and eligible edits without a separate guest cookie. Public order numbers are not access credentials.

Both clients use API responses as their primary connectivity signal and probe health during inactivity or suspected failure. A single delayed request does not block the interface: health probes confirm loss, with an eight-second startup grace and a three-second grace for an established connection. Probes are single-flight and spaced at least ten seconds apart. Browser guest/admin reconnection stops after two minutes of uninterrupted failure and requires a page reload; POS retries indefinitely. Successful responses during the retry window clear the dialog and retry startup reads. Authentication and request-limit errors are handled separately; health probes are exempt from the API request budget. Flutter observes transport health through its repository and publishes immutable connection snapshots. Its alert cubit compares active orders and a bounded set of recent terminal orders, so new/changed orders, cancellations and approaching/overdue deadlines can have distinct alerts. Both clients coalesce resource reloads and avoid reloading unrelated catalog/team data for an orders-only invalidation.

One role-scoped bootstrap response initializes the guest shop or operations application. Concurrent identical reads share only the in-flight request and mutations invalidate that sharing scope. Bootstrap/socket revisions avoid a redundant first refresh while detecting changes across subscription startup. The POS selects primitive appearance values and preserves its theme until the accent changes. See [performance measurements](performance.md) for the Firefox/Vite comparison and reproduction commands.

Preparation estimates are snapshotted per order. The server records the actual preparation start; both clients derive countdowns from that absolute timestamp. No preparation status transition is triggered by timer expiry. The archive supports both the legacy indexed order-number cursor and numbered pages with a maximum page size of 100. Numbered pages pin the newest visible order number until filters change or the user refreshes; counts and rows share a transaction. Text search normalizes Unicode, and date filters use venue-local day boundaries. Product grid reordering checks the complete product ID/version set before an atomic sort update.

## Deployment and maintenance

The application serves both built clients under one origin. Caddy terminates TLS and forwards WebSockets. Only the proxy is exposed in the production Compose file. The app trusts exactly one proxy hop in that deployment; direct development mode trusts none.

SQLite files and images live on local storage in the data volume. WAL files are not copied as a backup strategy: backups use SQLite's online backup API, then package the snapshot and immutable uploaded image files. Restores validate paths, format, database integrity and migration compatibility while holding the same directory lock as the server. The previous database and images are preserved in a recovery directory before replacement.

Future migrations must be added as new numbered SQL files. Never modify a released migration. A pre-migration database snapshot is created before subsequent migrations. Downgrades use a compatible backup, not automatic reverse migrations.

## Release and deployment artifacts

The `release` branch workflow validates version/history, runs application checks, then tests native amd64/arm64 images using one shared Flutter web artifact. Publication loads the exact tested image archives, publishes a draft with verified source/deployment assets, then promotes a stable or preview channel only after the matching GitHub Release exists. See [releasing](RELEASING.md). The optional host updater runs outside the application, uses the old image for an exclusive pre-migration backup and never mounts the Docker socket into the server.
