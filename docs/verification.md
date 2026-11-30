# Release candidate verification

This records rc.5 application acceptance. See [rc.6 release infrastructure verification](repository-verification.md) for the newer hosting/release work.

Verified release `1.0.0-rc.5` on 2026-11-30 using Windows, Node.js 22.20.0, Flutter 3.38.3 / Dart 3.10.1, Microsoft Edge and Playwright Firefox 159. Target container runtime is Node.js 26 LTS.

## Passed

| Check                           | Result              |
| ------------------------------- | ------------------- |
| TypeScript workspace checks     | Passed              |
| Backend integration tests       | 29 passed           |
| Web/cart/client tests           | 12 passed           |
| Flutter static analysis         | No issues           |
| Flutter BLoC/widget tests       | 12 passed           |
| Playwright browser tests        | 14 passed           |
| React production build          | Passed              |
| Flutter release web build       | Passed              |
| Compiled Node server smoke test | Passed              |
| Prettier check                  | Passed              |
| Release version/artifact checks | Passed              |
| Production dependency audit     | No known advisories |

All 67 distinct tests pass. The fourteen browser scenarios cover (the development and responsiveness cases also pass in Firefox):

1. Owner setup, invitation creation, guest product options, saved cart, checkout, Flutter order acceptance/preparation, paired pickup display, collection and print layout.
2. A checkout accepted by the server whose response is lost, draft restoration after reload, safe idempotent retry and guest cancellation.
3. A 360px touch/mobile shop with no horizontal overflow and complete checkout through the mobile cart.
4. Category/product/option editing, availability toggles, staff account creation, barista login, a new order through the Flutter POS on a 1024×768 viewport, and refusal of admin access for that barista.
5. SVG branding uploads, accent changes, receipt configuration/preview, public opening hours and remembered guest tracking.
6. Unicode staff names, six-field PIN login in React and Flutter, avatar logout and POS availability changes.
7. Guest order editing with blocked staff actions, audible Web Audio scheduling, visual alerts, POS toasts and revoked invitation feedback.
8. Day-group overlap validation and a stable pickup layout at 360px and 3840×2160, without an additional ready-order banner.
9. Tracking-only editing without cookies, queued editing, lease locks, estimated preparation progress, semantic colours and switching tracking hashes.
10. Pointer-based product reordering, optional default selections, preparation metadata and lazy archive pagination across more than 30 orders.
11. Physical PIN autosubmit, distinct Web Audio frequencies for cancellation, overdue ticket countdowns, tracking links, clipboard pairing/redemption and immersive fullscreen.
12. Offline/reconnect dialogs in administration, tracking, guest ordering and Flutter, with unsaved inputs and cart contents retained.
13. An actual Vite development proxy serving both React and compiled Flutter: JSON health responses on both paths, operation with a false browser Internet/offline indicator, real network loss and automatic recovery. The regression was first reproduced against rc.3 as HTML returned for `/health`.

14. Deliberately delayed startup data (2 seconds) and health probes (6.5 seconds), with one startup snapshot, responsive product dialogs and editable guest notes in both Edge and Firefox.

See [Firefox/Vite performance measurements](performance.md) for the cold-start and request-count comparison. Unit tests cover transient failures, immediate recovery, stale timeouts and read-sharing boundaries; backend tests verify scoped startup data and socket revisions.

Screenshots in this directory's `screenshots` folder were captured and visually inspected during the successful rc.3 browser runs; rc.4 and rc.5 change connectivity/performance without redesigning those layouts. The order data shown is isolated test data.

Contract generation was repeated and produced identical hashes after Dart formatting. Accent foreground selection was checked across 256 gray levels with a minimum contrast of 4.61:1.

The compiled-server smoke check is reproducible with `node scripts/smoke.mjs` after building the clients/server and generating the source archive. It uses an isolated temporary database. The compiled server separately served both health endpoints, API info, the operations HTML/JavaScript, local Roboto font files and the source ZIP successfully. Integration tests verify backup restoration, invitation/display revocation, pricing changes, concurrent order actions, private projections, real WebSocket notifications and automatic overdue backups after restart. New integration cases cover Unicode normalization, hashed PINs and lockouts, overlapping/overnight schedules, pending and queued edit leases, lease expiry, availability conflicts and copyable/revoked invitations. rc.3 adds duration snapshots and edit recalculation, tracking-only/staff editing, complete transition locks, default-option validation, atomic reorder conflicts, stable archive cursors, recent terminal events, staff display pairing and health availability under API throttling. rc.4 also checks both public health URLs without authentication or a remaining session request budget and verifies that Flutter health calls follow the configured API base. No external dependencies changed; the recorded production audit is from rc.3. The audio check verified a running AudioContext and oscillator creation and distinct action frequencies; physical speaker output still requires a check on the target device.

## Not yet verified locally

- Docker image/Compose execution: Docker is not installed in this workspace environment. CI includes an image build and container HTTP smoke test; the tag workflow builds amd64/arm64 images.
- Node.js 26 runtime and Linux container behavior are covered by the configured CI jobs, which have not been run against a remote repository yet.
- Safari/WebKit, physical touch hardware, real Internet/TLS deployment and recovery on the target host still require acceptance.

These limits are why the version is `1.0.0-rc.5`, rather than the stable 1.0.0 tag. Native apps, payment/fiscal functions and thermal printers are outside this candidate's scope.
