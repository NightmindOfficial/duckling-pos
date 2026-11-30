# Changelog

All components share one semantic product version.

## [1.0.0-rc.6] - 2026-11-30

### Changed

- Automatic releases after successful main-branch checks, with strict semantic version/history validation, immutable version tags, draft asset verification, SHA-256 manifests and separate stable/preview image channels.
- Native amd64/arm64 image smoke tests; publication reuses the exact tested images and shared Flutter build instead of rebuilding after validation.
- Ready-made registry deployments, optional source-build overlay and a guarded Linux host updater with pre-migration backup and unfinished-order protection.
- Repository presentation, contribution/issue templates, dependency update configuration and release instructions.
- Personal branding assets are kept outside version control, Docker builds and source archives; logo upload tests use neutral SVGs.

### Fixed

- SVG business logos are included in database/media backups and survive restoration.

### Deployment compatibility

- Compose service/volume keys are preserved. Compose now pulls published GHCR images; source checkouts use the additional compose.build.yaml overlay. Published deployment downloads contain the repository's actual image address automatically.
- Local Docker evaluation adds HOST_BIND_IP and HOST_PORT (defaults 127.0.0.1 and 8080), with PUBLIC_ORIGIN defaulting to http://localhost:8080. HTTPS uses DOMAIN as before. Keep existing .env, project name and data volume.
- No database migration or public API change. The guarded updater is available starting with rc.6; the first upgrade from rc.5 uses an admin backup and manual pull/redeploy.

## [1.0.0-rc.5] - 2026-11-30

### Changed

- Guest and operations startup use a role-scoped snapshot instead of sequential session/catalog/board requests. Matching socket revisions avoid a redundant initial reload while preserving updates across the subscription boundary and reconnects.
- Concurrent identical GETs share only the in-flight request; mutations invalidate that sharing scope. Branding and locale reuse startup metadata.
- Vite prebundles the browser dependencies and warms the guest entry point. Administration is loaded on demand. Browser imports no longer evaluate the server's validation schemas.
- POS theme data is reused until the accent changes; order updates no longer rebuild the application theme or unchanged product grids.
- Connectivity follows successful API traffic. Short startup delays and stale timeouts do not open a blocking dialog; confirmed loss still blocks actions and a successful response clears the dialog immediately. Idle health probes are less frequent.

### Validation

- Added controlled-delay responsiveness tests, request-sharing and connection-state tests, startup privacy/revision checks and a reproducible isolated Firefox/Vite profile (`scripts/profile.ts`).

## [1.0.0-rc.4] - 2026-11-30

### Fixed

- Health probes use `/api/v1/health` through the same API proxy as normal requests in React and Flutter. Vite also forwards the legacy `/health` URL, which previously returned the SPA HTML and incorrectly triggered a permanent connection dialog.
- A browser's offline/Internet indicator now triggers an actual server probe instead of blocking local/LAN access. Genuine server failures still show the recovery dialog and recover automatically.
- The public API health endpoint and legacy container-health endpoint remain outside the session request budget.

### Validation

- Added a real Vite/browser regression covering React, compiled Flutter, a false OS offline indicator, actual connection loss and recovery. The previous development response was reproduced as HTTP 200 with `text/html` instead of JSON.
- Added a Flutter transport check that keeps health requests under the configured API base.

## [1.0.0-rc.3] - 2026-11-30

### Added

- Optional product preparation durations with immutable order estimates, a shared preparation start, tracking progress/countdown and amber/red POS urgency pulses.
- Distinct audio for arrival, edits, acceptance, preparation, readiness, collection, cancellation and rejection.
- Touch and keyboard product reordering in the administration grid; cursor-based, lazy-loaded order history.
- Optional default selections in option groups, validated against each group's maximum.
- POS tracking buttons, kitchen badges and display pairing links; immersive pickup fullscreen.
- Automatic six-digit PIN submission, physical keyboard input and a proper backspace icon.
- Automatic connection recovery dialogs across React and Flutter interfaces, preserving current input.

### Fixed

- Tracking capabilities now permit eligible pending/queued edits without requiring a guest cookie. Editing also works when a staff session is present; the lease continues to block every staff transition.
- StrictMode no longer acquires a discarded editing lease. Public edit responses mask staff names.
- Settings no longer silently disable saving because of a hidden schedule error; validation explains the cause and opens the affected section.
- Admin Interface and Operations retain distinct browser titles. Tracker animations crossfade and use semantic green/red independent of branding.
- More restrained POS product tiles and a functional, scrollable product dialog with a persistent total/action area.
- Availability is consistently labelled “Nicht verfügbar”.
- Tracking follows hash changes when switching between remembered orders. Order invalidations refresh only relevant state, and rate-limit responses are distinguished from connectivity failures.

### Migration

- Migration `0003_order_timing.sql` adds order query indexes. Product durations and option defaults are optional; existing products and order snapshots remain valid. Old orders without estimates do not show a progress ring.

## [1.0.0-rc.2] - 2026-11-30

### Added

- Neutral default branding with configurable full/small SVG or raster logos, business details and accent colour.
- Structured settings with receipt and pickup previews, receipt layout/content controls and responsive pickup configuration.
- Weekly opening hours with day groups, automatic/manual/closed rules, overnight support and overlap validation.
- Six-field PIN login for React and Flutter, Unicode-normalized usernames, and account menus.
- Pending/queued guest order editing with renewable, expiring server leases; animated tracking and remembered active orders.
- POS availability controls, pastel category colours, category-grouped guest menus and product cards in administration.
- Default-on order audio unlocked by browser interaction, visual alerts and POS toasts; separate order acceptance and kitchen workflows with second-resolution timers.
- Copyable invitation links, immediate revocation and version information.

### Changed

- Restored the original product-dialog proportions and replaced wrapped POS navigation labels with adaptive navigation.
- Simplified preparation is the default; a separate queue remains optional. Kitchen staff can cancel preparation orders.
- Pickup highlights animate in place without adding a banner or moving the panels.

### Migration

- Migration `0002_customization.sql` adds category colours, normalized usernames, PIN hashes and edit leases. Existing business settings are retained and missing settings receive defaults.
- Invitations created by rc.1 used non-recoverable random tokens. The invitation list offers **Renew and copy link** for those entries; renewing invalidates the old invitation URL. Existing tracking links remain usable.

## [1.0.0-rc.1] - 2026-11-29

### Added

- Flutter/BLoC web POS, order acceptance, kitchen board and paired read-only pickup display.
- React mobile shop, product options, saved drafts, checkout, private live tracking and printable confirmations.
- Catalog/image, staff, invitation, pricing, settings, history and backup administration.
- Fastify/SQLite backend with transactional numbering, idempotent checkout, immutable snapshots, optimistic status changes and audit history.
- One-time setup, scoped access, revocation, TypeBox/OpenAPI contracts and generated Dart DTOs.
- German/English UI, Docker Compose/Caddy configuration, backups, locked offline restore and automated checks.

### Status

Web release candidate. Stable 1.0.0 requires acceptance on the target host and devices. Android, iOS, payments, fiscal functions and thermal printing are not included.
