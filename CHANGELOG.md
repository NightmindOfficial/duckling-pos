# Changelog

All components share one semantic product version.

## [1.1.0-rc.2] - 2026-12-07

### Changed

- Close the setup page after installation and redirect it to Login. Return branded 404 pages for unknown browser routes, with proper HTTP status codes in development and production, while missing API endpoints and assets remain plain 404 responses.
- Simplify reconnection messages and remove retry intervals and deadlines from user-facing text. Rename the current local Android profiles to Duckling Tablet and Duckling Phone and remove obsolete profiles.
- Paint a lightweight staff startup shell before loading React styles/bundles or the Flutter engine, without revealing the finished logo first. Preload a separate loading loop and fade into the ready interface without replaying the intro.
- Restore spacing below administration branding, simplify Dashboard and Team headings, align the guest-ordering switch, and center reconnection artwork and text over the blurred screen.
- Move the POS theme toggle next to the account menu and add an administrator-only appearance shortcut under Controls. Prefer the configured Android SDK tools over older ADB copies on PATH.
- Fix the reconnect animation's inherited top margin and inline-video baseline so the full cup remains visible on desktop and mobile.
- Add the application logo to the main and Operations documentation; link installation downloads to the latest published stable release.
- Replace the guest/admin reconnect spinner with the supplied loading animation. Retry every ten seconds for up to two minutes, then stop background reconnection and offer a page reload. POS reconnection continues every ten seconds without a deadline.
- Update Android and connectivity documentation to reflect the current implementation.
- Patch the transitive minimatch dependency to 11.0.10 to resolve the reported cache-key advisory.
- Preserve uncertain guest checkout payloads and idempotency keys when ordering closes, with a separate recovery action while the normal cart is hidden. Refresh browser regressions for closed carts and method choices.
- Keep reconnect overlays, application artwork and background blur out of printed receipts during an outage.

## [1.1.0-rc.1] - 2026-12-04

### Changed

- Add the application mark to launcher icons, POS/admin fallbacks, favicons and software updates while keeping guest venue branding and receipts independent.
- Play the supplied staff intro once at startup and use the looping loading animation, with reduced-motion and offline native fallbacks.
- Preselect visible guest product promos when they can be combined with the existing selection, retaining explicit opt-out.
- Fix Test order cancellations by deriving allowed reason codes from the shared preset definitions.
- Scope promo codes to whole categories, including future products; show guest category badges and retain POS card indicators. Preserve order eligibility snapshots.
- Preserve mandatory automatic codes when manual codes conflict, identify the code that prevents combination, and distinguish free products from missing eligible products.
- Reduce the guest cart promo section's padding, typography and visual nesting while retaining readable conditions and progress indicators.
- Redeem guest promo codes in the cart, show product-specific savings and minimum-spend progress, and retain method-incompatible codes without blocking checkout. Only effective codes consume redemptions or appear on receipts.
- Optionally advertise offers on guest product cards or apply them automatically when eligible. Automatic codes cannot be removed and are enforced by the server; visibility and automatic application default to off.
- Show order-method discounts in the guest cart, clear closed guest carts and reset POS codes when the last position is removed.
- Hide public acceptance controls when public access is disabled, add Mon–Thu periods and the Test order cancellation reason, and correct opening-hours help to refer to the header.
- Keep POS displays awake with a per-device switch under Operations controls; add mobile administration access and explicit rejection confirmation.
- Change the native app's server from the account menu or Operations controls, with a prefilled address, connection check and cancellation that preserves the current session and basket.
- Pause whole categories without changing individual product settings. Product duplicates start unavailable, and staff sessions expire after 12 hours.
- Configure public and invitation acceptance rules with explicit audience cards and shared-rule controls. Guest-menu orders follow these rules even with a signed-in team account; direct POS orders remain barista-confirmed. Use recorded preparation averages as a service-time reference.
- Manage promo codes in their own settings section, with fixed/percentage discounts, caps, redemption/date limits, product/invitation/method scopes and per-code combination controls. Multiple codes apply in selection order before configurable dine-in/takeaway and manual discounts; cancelled/rejected orders release their redemptions.
- Select POS promo codes from an eligibility-aware dropdown beside manual discounts. Product-specific offers have a percent indicator and default-on automatic application in the product configurator; invalid codes explain their exact restriction. Existing single-code orders and redemption counts are preserved.
- Simplify POS basket wording and remove the guest menu's live indicator while retaining live tracking and operations status.
- Configure shared-link preview titles and descriptions in business settings, with server-rendered metadata for chat crawlers.
- Prioritize tablet POS layouts while keeping portrait phones usable, including wider search controls and a full-screen mobile cart.
- Use local Android emulators for development; debug builds permit loopback HTTP connections. Android bundles are built locally on request, with no APK/AAB uploads to GitHub.

- New installations start with an empty menu, guest ordering disabled and all feature packages switched off. Existing settings and menus are preserved.
- The Access page supports optional public menu access alongside personalized invitation links. Closing guest ordering also blocks cart additions and review.
- Crop business logos, including SVGs, and improve administration typography and first-category guidance.
- Add the native Android POS app (`dev.nightmind.ducklingpos`) with server selection, encrypted sessions, live updates, sounds and the complete operations interface.
- Update the Flutter toolchain to 3.50.1 / Dart 3.14.0 and incorporate the reviewed dependency updates.
- Version bumps update workspace metadata without rewriting third-party lockfile entries, integrity values or SDK constraints.
- PIN sign-in is locked per IP for 24 hours after five failed attempts, including concurrent requests; password sign-in remains available.
- Improve iPad audio activation and recovery, isolate product-dialog scrolling and add shortcuts for POS builds and LAN testing.

## [1.0.0] - 2026-12-02

### Changed

- Update the test toolchain to patched Vitest 4.1.12, enforce Flutter lockfile hashes, refresh Docker build-stage CA certificates and check npm security advisories in CI.
- CI publishes from the `release` branch. Version comparisons, freshness guards and publication tests use the same branch; development and pull-request runs cannot publish.
- POS notifications use the configured business accent with contrasting message/action text in both light and dark themes.
- Overlapping dialogs and checkout success share a scroll lock, preventing a frozen tracker after navigation. Pending guest orders can change methods with server-validated restrictions, limits and recalculated takeaway discounts.
- Administration history adds search, source/status/method/date filters, selectable page size and stable numbered pages. Connection indicators rotate continuously; reduced-motion preferences remain respected.
- POS uses neutral dark surfaces with theme accents, aligned search/availability controls, seconds in its existing clock, matched avatar hover shapes and translated account actions. License controls are quieter; guest Login moves exclusively to the footer.
- License dialogs replace text-file navigation and source links in public/staff interfaces. Guest opening hours move beside language selection and sort by weekday/time.
- Categories offer 24 pastel colours, guarded drag-and-drop ordering in administration, wrapping desktop filters and a mobile category chooser. Price inputs support natural decimal/negative entry; active-order navigation stays in the same tab.
- Product editing groups methods, quantity limits and periods under Order restrictions. Single-method products use one visible limit while retaining the selected method's active allowance.
- Duckling POS uses source-available terms permitting unmodified self-hosting, normal configuration and branding. Code changes, redistribution and reuse require written permission; earlier grants and third-party rights remain unaffected. Runtime license/notice endpoints, repository metadata and Docker labels match those terms.
- First stable release: self-hosted guest ordering and tracking, touch POS, kitchen, optional pickup displays, administration, branding and backups. No payment processing or fiscal cash-register integration is included.
- Products support optional per-order quantity limits across all configurations and later additions. The order-methods package enables independent dine-in/takeaway limits; its absence restores the general limit. Menu, cart and POS explain limits, while the server enforces them for checkout and edits.
- Administration uses larger, more readable product category chips.
- Release images follow the stable GHCR channel. Administration checks published releases/images in the background and offers update notices with host-side installation instructions. Finish active orders and back up before updating; installations following preview must deliberately switch their Compose image to stable.

## [1.0.0-rc.21] - 2026-12-02

### Changed

- Zero-priced product positions read “gratis” in German and “free” in English across the menu, cart, POS and receipts; monetary totals retain their currency format.
- Administration announces available Docker updates and offers a manual check under Settings → System. Release images configure their own repository and channel; hourly background checks verify published releases against the promoted GHCR manifest, share a one-minute throttle and retain verified results during outages.
- Update checks never block startup or install containers. Deployment templates expose optional controls; the existing main-merge release pipeline and guarded host updater remain the publication and installation paths.

## [1.0.0-rc.20] - 2026-12-02

### Changed

- Administration keeps its header visible. Settings use an independent content scroller with persistent navigation and save controls, including horizontally scrollable tabs on smaller screens.
- Acceptance switches use consistent readable titles. Feature packages have structured icon headers, status labels, spaced dependency controls and distinct coming-soon sections.
- Pending POS tickets count down the configured acceptance deadline. They pulse amber in the warning window and red during the final five seconds, with distinct one-shot audio warnings. Shared deadline rules preserve preparation alerts; active guest edits defer pending sounds and the server remains the rejection authority.

## [1.0.0-rc.19] - 2026-12-01

### Changed

- Guest product images use a subtle dark lower gradient beneath their highlight/status overlays. Unavailable and time-closed products share a grey image/property layer and keep property icons collapsed.
- Guest category filters have a selected outline, richer hover/active shades, contrast-aware labels and a neutral All category with a layers icon.
- Contains alcohol replaces the selectable Alcohol-free declaration with a wine-glass icon and a distinct identifier. A migration removes retired declarations from live products/options and bumps versions; historical order snapshots retain their original meaning.

## [1.0.0-rc.18] - 2026-12-01

### Changed

- Guest mobile cards keep reliable badge spacing, use readable availability pills and show highlights at the bottom of product images. Method restrictions appear in details and baskets; property chips expand only over the image or with keyboard focus.
- Mobile baskets show one heading. Option restriction chips sit beneath names with consistent spacing. Closed signature products leave the spotlight while remaining visible in their category.
- Tracking appearance includes an optional checkout confirmation with coffee, stamped-ticket and celebration variants, localized copy, duration, background, branding and pickup-code controls. The overlay fades out over live tracking once it has loaded.
- Pickup display is a feature package, enabled for existing installations. Disabling it removes POS/settings access and invalidates paired sessions and unused links. Settings navigation separates core functions from package settings.
- Unanswered guest requests can expire after a configured number of minutes. The server checks every five seconds, respects active editing leases and records the automatic rejection reason.
- Kitchen/order action buttons have larger touch targets and an outlined decline action. Caffeine-free is available as a product/option property.
- Administration groups products under category headings in menu order. Live catalog changes explain blocked guest/POS baskets and offer an explicit review action which removes unavailable products and options.

## [1.0.0-rc.17] - 2026-12-01

### Changed

- Image property chips use premeasured, single-line labels with fixed height and staged position/width transitions. Highlight badges keep row spacing; the touch property legend follows the products.
- Guest baskets and review use larger titles, prices and totals, paired edit/remove icons and a clearer quantity stepper. Method choices are animated accessible cards and explanations name the unsupported method.
- Catalog availability switches keep a stable Available label.
- Receipt pages subscribe to live order/settings changes, including private tracking links and staff receipt URLs.
- Successful guest checkout shows a branded full-screen coffee/check animation and pickup code before tracking. The sequence can be skipped, respects reduced motion and saves the tracking link before playing.

## [1.0.0-rc.16] - 2026-12-01

### Changed

- Guest review remains reachable with invalid carts. Checkout computes shared order methods, disables unsupported choices with explanations, and offers per-position editing/removal to resolve incompatible configurations without clearing the basket.
- Product and option restrictions use icon chips. POS highlights incompatible products and basket positions, explains blocked checkout and confirms method changes when adding restricted products or selecting options.
- Image property chips collapse to circular icons and expand on pointer hover/keyboard focus. Touch devices show a property legend; detail/editor chips remain expanded with consistent spacing.
- A single product method is inherited by all options. Their method controls are hidden and redundant restrictions are cleared on save; legacy contradictory option restrictions no longer override the product.
- Printed receipts omit active status labels while retaining configured terminal status labels. Screen previews remain unchanged.
- Operations adds a role-scoped Controls page below Pickup display. Baristas and administrators can pause/re-enable guest ordering through a narrow endpoint without modifying acceptance schedules or other settings.

## [1.0.0-rc.15] - 2026-12-01

### Changed

- Guest property filters start collapsed and find feasible option-based properties. Menu chips distinguish guaranteed properties from dashed “possible” properties; mutually exclusive options cannot satisfy incompatible combined filters.
- Product highlights use switches with live badge previews; property cards preview their chips. Option availability/defaults use stable switch labels, and options accept negative price adjustments with non-negative final product prices.
- POS order methods use compact “To Go” labels. Products and options can restrict their order methods, enforced at checkout and during edits/additions.
- The Prices package optionally enables staff percentage/fixed discounts for individual positions or entire orders. Order methods optionally grants automatic takeaway discounts. Pricing and discount policies are snapshotted, receipts itemize deductions, and ambiguous retries retain the original body.
- Staff cancellations and rejections offer optional preset/free-text reasons, shown in tracking and receipts. The uncollected preset is restricted to ready orders.
- Guest menu, greetings and checkout copy are editable in German and English. A dedicated tracker appearance tab configures each status, shared copy, animations, progress, details, history, actions, sizing and presentation.
- Receipt printing and the Prices package’s Taxes subsection appear as coming-soon placeholders.

## [1.0.0-rc.14] - 2026-12-01

### Changed

- Business small logos become browser favicons, with the default icon restored when removed. Guest and admin footers include a linked, current-year nightmind.dev copyright.
- Guest product properties use distinct colours and icons, and can be combined as filters across categories, search and Signature Picks. Category buttons and secondary guest copy are larger.
- The optional Order methods package records dine-in/takeaway choices from guest checkout and the POS basket, preserving them on tickets, tracking, receipts and history. The server requires a choice when enabled.
- Package toggles and direct catalog availability/Signature Picks controls use accessible switches. Highlights move to a dedicated product-editor tab. Product context menus support duplication, archiving/restoration and confirmed deletion.
- Account menus open on hover and close when leaving, while retaining keyboard/touch use. POS dark mode is stored per user and uses adaptive staff surfaces, controls and status colours; pickup-display branding remains independent.
- Remove decorative administration pre-headings and the web reconnection kicker. Existing configurable guest placeholders and spotlight text remain unchanged.

## [1.0.0-rc.13] - 2026-12-01

### Changed

- Signature Picks use compact cards, including for a single featured product. Appearance settings control their bilingual text, colour, style, layout, card size, product limit, imagery, descriptions, highlights and symbol, with a live preview.
- Closed-category notices join the configurable guest placeholders, including an optional opening countdown. Product tags appear as chips over menu images.
- POS staff can explicitly confirm an exception to product/category ordering periods. Guests remain restricted; manual unavailability, archived products and unavailable options cannot be overridden. Ambiguous retries preserve the confirmation.
- Products and categories can be permanently deleted from their editors. Non-empty categories require explicit confirmation of all included products; concurrent catalog changes invalidate stale deletion requests. Historical orders and receipts retain their snapshots.
- Product editors support pointer, touch and keyboard reordering of options and option groups with dnd-kit.
- The POS submit action is larger, separated from the order note and labelled “Bestellung abschicken”. Guest checkout omits free/payment copy when Prices is disabled; currency settings now belong to the Prices package.

## [1.0.0-rc.12] - 2026-12-01

### Changed

- Fix administration loading under Vite development mode by prebundling the image cropper and its CommonJS dependency.
- Clear guest carts after confirmed session expiry or missing authorization, and hide cached positions while session verification is pending.
- Combine identical product configurations into a single cart position in guest and POS interfaces, including restored drafts. Options are compared independently of selection order; different notes remain separate. Existing checkout retries retain their original request and idempotency key.
- Replace the stretched time-window chip with a compact rounded label and reduce the POS order-note field to one initial line, expanding to three as needed.
- Remember the POS sound preference on each device, defaulting to enabled; muted devices no longer initialize audio on startup.

## [1.0.0-rc.11] - 2026-12-01

### Changed

- Reconnection probes share a four-second minimum interval, with quiet heartbeats, a blurred backdrop and a bottom sheet. Confirmed recovery produces a green animated toast in web and Flutter interfaces.
- Guest menus feature optional Signature Picks and combinable New, Bestseller and Limited badges. Time-limited products explain their ordering periods; selected closed categories show a countdown and muted products.
- Product and option details use eight simple tags instead of the previous allergen/additive editor. Existing historical declarations remain readable by the server.
- Product uploads accept up to 15 MiB. The react-easy-crop editor supports focus, zoom and aspect ratios; sharp validates and stores the crop while retaining the original for later adjustments.
- POS account settings let staff change their own password and PIN after confirming their current password. Unpriced orders omit the free-of-charge label.
- The administration dashboard includes venue-local daily totals, preparation performance, workload, order sources, popular products and a seven-day trend.

### Upgrade notes

- Migration `0008_order_created_index.sql` adds the index used by dashboard queries. Existing products start without Signature Picks, highlights or dietary tags. Image and account endpoints require no additional services.

## [1.0.0-rc.10] - 2026-12-01

### Changed

- Guest placeholders have editable German/English text, symbols, alignment and styles. Appearance settings use separate tabs and a floating save bar; generic marketing labels are removed.
- Prices move to Settings → Feature packages, backed by a package registry for future optional workflows.
- Products and categories can restrict ordering to weekly time windows in the business timezone. Overnight windows are supported, overlapping periods are rejected and both restrictions are enforced at checkout.
- Product and option details support allergen and additive declarations. Selected options contribute their information to the product details and immutable order snapshots.
- POS highlights paused guest ordering and requires an explicit confirmation to submit during a pause, including when ordering closes during checkout.
- Pickup displays can show a configurable, multilingual pause notice above active tickets or across the main display when no active orders remain.

### Upgrade notes

- Migration `0007_category_availability.sql` adds category time windows. Existing products and categories remain available without time restrictions. Existing appearance and price settings are preserved.

## [1.0.0-rc.9] - 2026-11-30

### Changed

- Product placeholders blend the category colour with the theme accent in the guest menu, administration and Flutter POS.
- Pickup displays show either the configured logo or the business name. Ambient movement lives inside preparation/ready panels; language changes fade fully out before the new text fades in.
- Kitchen tickets remain FIFO using their arrival sequence, with near-due and overdue tickets promoted only when attention is needed.

### Fixed

- Development invitations no longer crash on a stale prebundled settings module. Browser-safe workspace modules are loaded from current source and unexpected render failures show a reload action.
- StrictMode shares concurrent invitation redemption. A delayed guest-expiry response cannot clear a newly redeemed session cookie.

### Upgrade notes

- No database migration. Restart the development server once so Vite reloads the workspace module configuration.

## [1.0.0-rc.8] - 2026-11-30

### Changed

- Guests can request additional items during preparation. Originals stay immutable, every addition requires barista approval, and editing or pending additions block readiness. Rejection keeps the original order running.
- Separate guest/POS appearance settings cover layout, density, text size, product images, descriptions, search, category filters and navigation. Missing product photos use stable pastel gradients and the optional small business logo.
- Administration uses Products terminology, conventional noun capitalization, larger themed navigation, clearer invitation forms and a prominent POS link opening a new tab.
- Receipt pickup codes fit on one line; kitchen tickets sort by remaining preparation time. Pickup displays add gentle ambient animation and configurable, fading German/English language rotation.
- Guest sessions expire after ten minutes without interaction or ordering. Background refreshes do not extend access; private tracking capabilities remain valid.

### Fixed

- Nullable pickup-prefix inheritance survives HTTP validation; an explicit empty prefix remains distinct from using the global default.

### Upgrade notes

- Migrations 0005 and 0006 add guest activity timestamps and editing modes. Existing guest sessions receive a new ten-minute inactivity window; staff/display sessions keep their existing lifetime.
- Appearance defaults preserve the previous grid layout. New display animation is enabled by default; language rotation is opt-in. English versions of custom display text can be set separately.

## [1.0.0-rc.7] - 2026-11-30

### Changed

- Configurable pickup codes: numeric prefixes by source/invitation, 1–4 digits, timezone-aware resets and bounded rollover; balanced random city phrases in German or English.
- Permanent order numbers are separate from pickup codes and appear in history, staff tickets, tracking details and optional receipt fields.
- Order-level preparation estimates use a service target, batched quantities, variety, options, notes and preparation load. Product-level preparation durations are removed.
- Guest tracking shows approximate minutes with an easing progress ring and optional repeating pickup sound. Staff receive due/overdue warnings instead of ready/collected sounds; transient POS toasts dismiss automatically.
- Catalog filters and a reorganized product editor, option availability controls in administration/POS, invitation greetings, per-link order counts and a compact closed-order notice.

### Upgrade notes

- Migration 0004 preserves existing orders and adds permanent identifiers and invitation metadata. Existing order estimates remain intact; newly started preparation uses the new estimator. Product duration fields are retired.
- The default service target is 3 minutes. New numeric codes start at zero and skip codes still assigned to active orders. If all eligible codes are occupied, ordering waits instead of inventing longer codes or duplicating a phrase. Existing pickup labels do not change.
- No new environment variables. Back up before updating.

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
