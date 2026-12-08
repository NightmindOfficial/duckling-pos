# Contributing

Bug reports and feature requests are welcome. Read the README and architecture guide first. The source-available license permits unmodified self-hosting; obtain prior written permission before modifying the code or preparing a patch. Code contributions are accepted only under a separately agreed written arrangement covering integration, modification and publication by the project maintainer.

For authorized changes, keep the scope focused and describe user-visible behavior and validation in pull requests.

- Use strict TypeScript, schema validation and parameterized queries at server boundaries.
- Keep network/persistence logic outside widgets. Flutter blocs coordinate through repositories, never direct dependencies on one another.
- Preserve immutable order snapshots, server-calculated totals, idempotency and expected-version checks.
- Add new numbered migrations; never rewrite a released migration. Include upgrade/restore coverage.
- Keep customer data, secrets, databases and build outputs out of Git.
- Support German/English text, semantic labels and primary touch targets of at least 48 logical pixels.

Run the checks below. Format TypeScript/React/CSS/docs with `npx prettier --write .` and Flutter with `dart format lib test`. API changes require regenerated schemas and DTOs.

## Checks

```sh
npm run build -w @duckling/contracts
npm run check
npm run security:check
npm test
npm run release:test
npm run release:check
npx prettier --check .
```

For API changes, regenerate contracts and format generated Dart. Run `flutter analyze`, `flutter test` and `dart format --output=none --set-exit-if-changed lib test` in `apps/operations`. Build both web clients before browser checks; run `npm run test:e2e` and the focused Firefox cases from the release guide. All fixture databases must be temporary.

For release validation, install and use Playwright's bundled Chromium and Firefox (`npx playwright install chromium firefox`). Leave `PLAYWRIGHT_CHANNEL` unset: a locally installed Edge or Chrome can behave differently from the browser version pinned by the lockfile. Flutter text inputs should use the shared focus-aware helper in `tests/e2e/helpers/flutter.ts`.

CI installs Flutter dependencies with `flutter pub get --enforce-lockfile`, so a changed resolution or package content hash fails instead of silently rewriting the lockfile. Review package advisories with `flutter pub outdated --show-all` and check SDK advisories separately; package audits do not cover the SDK or OS.

`npm run check` also type-checks the browser tests and Playwright configuration. Use `npm run check:e2e` to run that check separately.

## Branches and releases

Use a fresh branch for a focused change; `dev` and `development` are supported integration branches, `release` is the release branch. PRs describe resulting behavior, validation and API/database/environment compatibility. Review shipped scope and the target version before release.

All components share one semantic product version. Run `npm run version:set -- VERSION`, write CHANGELOG, regenerate contracts and commit the result. Documentation/tests/CI-tool changes alone do not require a new product release; shipped code/config changes do. CI validates this against the PR base and release history.

After merging to `release`, green checks publish pending versions automatically with tested images and verified downloads. Do not create tags manually or overwrite released artifacts. See [release guide](docs/RELEASING.md) and [hosting](docs/operations.md).

Preserve third-party notices and avoid incompatible copied code. The repository license does not transfer contributors' copyrights or authorize relicensing their earlier work. Earlier license grants remain unaffected. Follow the [community conduct](CODE_OF_CONDUCT.md).
