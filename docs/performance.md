# Startup and interaction measurements

Measured locally on 2026-11-30 with Windows, Node.js 22.20.0, Playwright Firefox 159 and the actual Vite development server. Each run used a new browser context, freshly optimized Vite dependencies, the same eight-product starter menu and an isolated temporary database. No deployment data was changed.

| Measurement                                                   |     rc.4 |     rc.5 |
| ------------------------------------------------------------- | -------: | -------: |
| Guest menu usable after navigation                            | 7,678 ms |   962 ms |
| Guest API requests through first interaction + 5 seconds idle |       17 |        1 |
| POS usable after navigation                                   | 2,310 ms | 1,856 ms |
| POS API requests in the same window                           |       13 |        1 |
| POS product dialog, browser automation end to end             |   297 ms |   230 ms |
| Guest product dialog, browser automation end to end           |   144 ms |   503 ms |
| Vite server creation/listening                                |   373 ms |   806 ms |

These are individual cold-run observations, not universal latency guarantees. Dialog timings include browser automation's element stability and layout checks; the faster first page can still be settling when its first control becomes visible. The guest first-click sample was slower, so it is included rather than claiming every timing improved. Controlled-delay tests separately verify that both guest and POS product dialogs stay interactive while health requests take 6.5 seconds and startup data takes 2 seconds.

The dominant guest cold-start delay was Vite's dependency discovery/crawl. The explicit browser dependency list, disabled discovery hold, warmed guest modules and lightweight contract entry points avoid that work on the first navigation. Administration is loaded on demand. If adding a browser runtime dependency, update the explicit dependency list in `apps/web/vite.config.ts`, particularly for CommonJS packages.

## Data and rendering changes

- `/api/v1/bootstrap` returns one role-scoped startup snapshot: guests get their menu, staff get their operational state, displays get only pickup state, and unauthenticated clients get public business information. No response cache persists private snapshots.
- Simultaneous identical GET requests share the pending request. Any mutation starts a new sharing scope, so a read from an older login cannot be reused for a new session. Branding and language can reuse pending startup metadata.
- The bootstrap and socket handshake carry a revision. Matching revisions avoid an initial redundant reload; a mismatch or reconnect fetches current state. This preserves changes occurring between the HTTP snapshot and socket subscription.
- The POS caches theme data by accent and selects only changed appearance/catalog values. Order-only updates do not recreate the theme or unchanged product grids.
- Successful API traffic confirms connectivity immediately. Idle health checks are only needed after inactivity. A failure is confirmed with health probes before showing a blocking dialog: startup has an eight-second grace period, and an established connection has three seconds. Probes are single-flight with a ten-second retry interval. Guest/admin pages stop reconnecting after two minutes and request a reload; POS retries indefinitely. Successful responses within that window cancel stale failures, clear the dialog, and retry failed startup reads even when a dialog was never shown. Commands are not automatically repeated by this mechanism.

## Reproduce

After installing dependencies and building the contracts and Flutter web app:

```sh
npx playwright install firefox
npx tsx scripts/profile.ts
```

The script creates and removes its own database and servers, forces a fresh Vite dependency build, prints the timings and writes `test-results/performance.json`. It measures the same paths used by `npm run dev`; the dynamic test origin is also used for WebSocket authorization.

The focused Firefox regression command is:

```sh
PLAYWRIGHT_BROWSER=firefox npx playwright test tests/e2e/dev-proxy.spec.ts tests/e2e/responsiveness.spec.ts
```

All normal functionality is also checked by the full browser suite. Firefox and Edge timings will vary with hardware, antivirus, caches and network conditions.
