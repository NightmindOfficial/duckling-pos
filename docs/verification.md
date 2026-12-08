# Verification

Run checks from the repository root with the Node and Flutter versions used by `.github/workflows/ci.yaml`. Tests use temporary databases and sample menus; never point them at a running cafe's data directory.

## Automated checks

```sh
npm ci
npm run build -w @duckling/contracts
node scripts/flutter.mjs pub get --enforce-lockfile
npm run release:check
npm run release:test
npm run check
npm run security:check
npm test
npx prettier --check .
node scripts/flutter.mjs analyze
node scripts/flutter.mjs test
npm run build:pos
npm run build
npm run source
node scripts/smoke.mjs
npx playwright install chromium firefox
npm run test:e2e
```

Check Dart formatting with `dart format --output=none --set-exit-if-changed lib test` in `apps/operations`, using the same SDK as the wrapper. API changes require `npm run contracts`, followed by formatting the generated Dart files; the result must be committed.

Run the Firefox development/connectivity cases as well:

```sh
PLAYWRIGHT_BROWSER=firefox npx playwright test tests/e2e/dev-proxy.spec.ts tests/e2e/responsiveness.spec.ts
```

That environment-variable syntax is for Bash; in PowerShell, set `$env:PLAYWRIGHT_BROWSER='firefox'` first. Leave `PLAYWRIGHT_CHANNEL` unset so tests use the locked Playwright browsers.

CI also builds the Android Debug app and tests native Linux `amd64`/`arm64` images. Docker startup, volume persistence and backup/restore must pass before publication. Local tests on Windows do not replace those container checks.

## Before a preview

- Start a fresh installation. Complete setup, create a category/product, enable the packages needed for the test and invite a guest. Revisit `/setup` and an unknown route.
- Try POS login/PIN, product options, editing a basket position, guest checkout, order acceptance, preparation, pickup and cancellation. Check both languages and light/dark POS themes.
- On a phone and tablet, try long option lists, cart warnings, keyboard entry and receipt navigation. In native Android, open print preview and cancel it, then return to the POS.
- Disconnect and reconnect a client. Confirm pending submissions retain their original retry payload and are not duplicated.
- Upgrade a copy of the previous release's data, verify existing orders/settings and restore its backup with the matching image. Check the target NAS/proxy configuration.
- Review release notes and the English README screenshots. Verify publication and an anonymous GHCR pull after merging.

Use a physical Android device in Profile mode for performance checks. Test sounds and display-awake behavior on the intended hardware; automated audio assertions cannot verify a speaker's output. See [Android testing](android.md) and [performance](performance.md).
