# Contributing

Keep changes focused and describe user-visible behavior and validation in pull requests. Read the README and architecture guide first.

- Use strict TypeScript, schema validation and parameterized queries at server boundaries.
- Keep network/persistence logic outside widgets. Flutter blocs coordinate through repositories, never direct dependencies on one another.
- Preserve immutable order snapshots, server-calculated totals, idempotency and expected-version checks.
- Add new numbered migrations; never rewrite a released migration. Include upgrade/restore coverage.
- Keep customer data, secrets, databases and build outputs out of Git.
- Support German/English text, semantic labels and primary touch targets of at least 48 logical pixels.

Run the README checks. Format TypeScript/React/CSS/docs with `npx prettier --write .` and Flutter with `dart format lib test`. API changes require regenerated schemas and DTOs.

## Releases

All application manifests, contracts, Flutter version, API info and Compose tags share one `MAJOR.MINOR.PATCH` product version. Update CHANGELOG together; prereleases use identifiers such as `1.0.0-rc.1`.

After 1.0, incompatible documented REST, WebSocket or deployment/configuration changes require a major release. Compatible features increment minor; compatible fixes increment patch. Internal refactoring does not create a new public API version.

The tag-triggered release workflow runs checks and builds multi-platform images. Promote a candidate to stable only after browser, device and installation acceptance.

Contributions are under AGPL-3.0-only. Preserve third-party notices and avoid incompatible copied code. No contributor agreement is required.
