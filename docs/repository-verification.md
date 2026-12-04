# Release infrastructure verification

Prepared `1.0.0-rc.6` on 2026-11-30 in the existing Windows checkout. The remote and GitHub settings remain under the maintainer's control; no repository, release, image or deployment was published by local checks.

## Local checks

- Strict TypeScript workspace checks; React/server builds and Flutter release web build.
- 30 backend integration tests, including SVG-logo backup/restoration and exclusive, quiet-queue pre-update backup without migrations.
- 12 web tests and 12 Flutter tests; Flutter analysis reports no issues.
- 14 application browser scenarios in Edge; focused Vite/reconnect/responsiveness scenarios also run in Firefox.
- 12 release/host-updater tests: canonical SemVer and version policy, release-note validation, draft-first publication, immutable published releases/images, corrupt uploads, foreign drafts, advancing release branch, check-only behavior, digest binding and backup-failure recovery. Docker calls in these updater/publication tests are simulated.
- `actionlint` 1.7.12 validates both GitHub workflow definitions. Compose/Dependabot/workflow YAML parses successfully. Prettier and generated-contract/release consistency checks pass.
- Local release packaging for the deliberately fictitious `example/duckling-pos` verifies source/deployment archives, expected assets, version, checksums and manifest. These example packages are inspection fixtures, not publicly installable images. Actual CI substitutes `GITHUB_REPOSITORY` automatically.
- The compiled server smoke checks health, public startup snapshot, both web clients, local fonts and the current source ZIP using a temporary database.

Existing deployment data is untouched. No UI layout redesign was part of this change. The [rc.5 application verification](verification.md) and [Firefox performance measurements](performance.md) remain historical records; rc.6 repeats application regressions and adds release/hosting infrastructure.

## First remote run still required

Docker Engine/Desktop is not installed here. Native Linux amd64/arm64 builds, real Compose startup and image backup/restore, GHCR access/push, GitHub draft upload/publication and image-channel promotion therefore cannot be claimed as locally executed. They are configured CI checks, not a substitute for the first actual successful run.

Inspect the complete first `release` run, make GHCR public and test an anonymous pull. Then test a fresh installation, a persistent-volume update and recovery on your real Docker host before relying on it. GitHub runner availability, organization policy and public DNS/certificate issuance depend on that environment.

No automatic production rollout occurs. Stable/preview channels move only through the successful release workflow; installations update through explicit pull/redeploy or an explicitly enabled host updater.
