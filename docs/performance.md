# Performance and startup

Use production web builds for browser measurements and a physical Android device in Profile mode for native measurements. Emulator Debug startup includes engine/resource initialization and runtime compilation; it is not a release benchmark.

## Browser startup

Staff pages first paint a small HTML shell, then load React/CSS or Flutter alongside the intro. The intro completes once. When the page is ready, the loading loop is interrupted immediately and the shell fades out. Reduced-motion preferences use a static mark.

Inspect these Performance API marks in browser DevTools:

| Mark                      | Meaning                                    |
| ------------------------- | ------------------------------------------ |
| `duckling.boot.started`   | Startup shell created                      |
| `duckling.intro.visible`  | Intro playback started                     |
| `duckling.intro.finished` | Intro ended, or its decoder failed/stalled |
| `duckling.app.ready`      | Initial interface data/rendering is ready  |
| `duckling.boot.fade`      | Handover begins                            |
| `duckling.boot.hidden`    | Startup shell removed                      |

The later of intro completion and application readiness determines handover. Separate data readiness from the intentionally visible intro when reporting startup time. Use fresh browser contexts and report browser, build mode, device, cache state and network conditions.

`tests/e2e/startup-animation.spec.ts` blocks bundles/data to verify early painting, intro-to-loop handover, immediate loop interruption and failure recovery. It also checks reconnect artwork on desktop and phone.

## Android startup

Debug Logcat entries tagged `DucklingStartup` report first intro frame, intro completion, app readiness and splash removal. The native TextureView plays while Flutter initializes and supports fading the complete overlay. Compare cold launches with returning to an existing activity; the first launch after installing a Debug APK also extracts development resources.

For meaningful timings, connect a real device and use `npm run dev:android -- --profile -d DEVICE_ID`. Profile builds follow release connection rules, so configure an HTTPS server. Check a device comparable to the slowest hardware you intend to support. See [Flutter profiling](https://docs.flutter.dev/perf/ui-performance) and the [Android guide](android.md).

## Development diagnostics

To measure Firefox against the Vite development path:

```sh
npx playwright install firefox
npx tsx scripts/profile.ts
```

The script uses its own temporary database and servers, clears Vite's dependency cache for the measurement and writes `test-results/performance.json`. Results are local diagnostics; keep them outside the repository. React/backend changes reload through `npm run dev`; Flutter web changes need `npm run build:pos` and a browser reload.

Vite's explicit dependency list avoids a monorepo crawl at first navigation. When adding a browser runtime dependency, review `apps/web/vite.config.ts`, especially CommonJS packages. Role-scoped bootstrap reads, shared in-flight requests and socket revisions avoid redundant startup fetches. Order-only updates preserve unchanged catalog and appearance data.

## Connectivity

Connection checks are independent of page initialization. API responses confirm reachability; health probes are single-flight and spaced at least ten seconds apart. Startup and established connections have separate grace periods, so one delayed request does not immediately block ordering. Guest/admin retry for up to two minutes and then offer reload; POS retries indefinitely. Pending writes keep their original payload and idempotency key.

See the [verification guide](verification.md) for regression commands and the [architecture](architecture.md) for state and transport boundaries.
