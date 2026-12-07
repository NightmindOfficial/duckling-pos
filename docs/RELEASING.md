# Releases and versions

Duckling ships its server and web clients together under one `MAJOR.MINOR.PATCH` version. Flutter's build number increments separately. SemVer prereleases such as `1.0.0-rc.6` use the **preview** image channel; stable versions use **stable**. Version tags are `v1.0.0-rc.6`, and Docker version tags omit the leading `v`. No manual Git tag is needed.

This adapts the tested-artifact and draft-release approach of [ASN Labeler](https://github.com/NightmindOfficial/asn-labeler/blob/main/docs/RELEASING.md) to a single web product. Server and browser clients are updated as one installation.

Before publishing, review `LICENSE` and `NOTICE`. The current source-available terms permit unmodified self-hosting and require written permission for code changes, redistribution and reuse. Keep third-party licenses and earlier grants intact. The image includes those terms at `/license.txt` and credits at `/notice.txt`; this change does not revoke earlier AGPL grants or relicense third-party components.

Released images include their publishing repository for automatic admin update notices. Checks run after startup and hourly, confirm that the published release's image digest matches the promoted GHCR channel, and can be requested manually under **Settings → System**. The repository and package must be public. Installation remains a separate Docker pull/redeploy or guarded host update; no Docker socket is exposed to the application. See [operations](operations.md#updates) for optional controls and pinned-version deployments.

## Normal release

1. Start a fresh feature branch from current `release`, or work on `dev`/`development`. Pull before starting the next release.
2. For shipped changes, run `npm run version:set -- 1.0.0-rc.7` (choose the intended version). This updates workspace manifests/lockfile, contract version, Flutter version/build, README and source-build tag together. Replace the TODO changelog entry with actual changes and configuration/migration instructions.
3. Run `npm run contracts`, then `dart format apps/operations/lib/core/generated`. Commit generated contracts along with source. Run the checks in CONTRIBUTING.
4. Push and open a PR to `release`. **CI gate** must pass. Titles and commit messages do not determine release versions.
5. Merge. The `release` run repeats validation, builds and tests the web clients and both Linux image architectures, then creates a GitHub Release automatically if the version is pending.
6. Confirm **Publish release / Publish tested artifacts** succeeded. Check the expected version, downloads and GHCR channel. Only then update installations.

A source/configuration change requires a newer version than the PR base and latest reachable release. Before the repository's first version tag, pre-publication corrections may keep the initial version, so final fixes can still ship as 1.0.0. Existing registry images and published assets remain immutable, including in this initial-release case. Documentation, tests and release tools alone can merge without a release. Version numbers cannot go backwards or reuse a published version for new shipped content. After 1.0, incompatible public API, deployment/configuration or compatibility changes require a major bump; compatible features a minor bump, fixes a patch bump. Build metadata is deliberately excluded from release filenames/tags.

The workflow runs on PRs targeting `release`, `dev` or `development`, pushes to `release`, and manual **Run workflow**. A push to a development branch updates its open PR checks; it does not start a duplicate branch run. Without an open PR, use **Run workflow** to check a development branch on demand. Only a `release` push/manual run can publish. Tags do not trigger another release pipeline. First `release` push can publish the initial candidate; prepare GitHub settings before doing it.

PR checks validate GitHub's proposed merge. After merging, the release run builds and tests the final commit and produces its publication artifacts. Release images and manifests are bound to that final checked commit.

## Preview to stable

Use a new prerelease version such as `npm run version:set -- 1.1.0-rc.2`, complete its changelog notes and generated contracts, then merge the checked PR into `release`. CI publishes the prerelease and version image, then advances the `preview` GHCR tag. `stable` remains unchanged. Pushes to `dev` alone do not publish.

For the stable release, keep the tested feature changes, set `npm run version:set -- 1.1.0`, update notes/contracts and merge through the same checks. This publishes a separate stable version and advances `stable`. Keep the old RC release and its tag intact. Editing GitHub's prerelease checkbox alone does not change the embedded app version, deployment package or Docker update channel and is not the promotion process for this project.

Preview installations follow `ghcr.io/nightmindofficial/duckling-pos:preview`. To return to stable, change their Compose image to `ghcr.io/nightmindofficial/duckling-pos:stable`, remove an explicit `UPDATE_CHANNEL=preview` override (or set it to `stable`), then pull and recreate the container. `preview` does not automatically become the stable tag. A preview containing newer database migrations must not be downgraded to an older stable image; switch when the matching stable release is available.

## What CI checks

- Release notes, canonical SemVer, changed shipped files and tag history.
- Release automation tests, TypeScript, backend/web tests, formatting and generated-contract drift.
- npm security advisories, including development dependencies; moderate and higher findings stop CI.
- Flutter analysis/widget/BLoC tests and a release web build.
- Full Chromium E2E suite, plus Firefox Vite/connectivity/responsiveness regressions.
- Native Linux amd64 and arm64 container builds, startup, persistent restart, offline backup and restoration. CI builds Flutter once and uses the same web artifact for both images.
- A single **CI gate** fails if any preceding job failed, was cancelled or skipped.

Actions are pinned to reviewed commit SHAs; Dependabot proposes updates. Default job permissions are read-only. Only publication receives `contents: write` and `packages: write`, using the built-in `GITHUB_TOKEN`.

## Dependency maintenance

Dependabot checks for routine version updates monthly and groups minor/patch updates into at most one open PR per ecosystem, targeting `dev`. These integration PRs run all application/container checks without requiring a product version bump and cannot publish. Set the version and release notes once when preparing `dev` for `release`; PRs targeting `release` retain the strict version-bump requirement. Review major upgrades manually. Update the Flutter SDK image in `Dockerfile` together with the SDK version in CI; SDK image updates are excluded from Dependabot.

The configuration takes effect after it reaches the default branch (`release`). Existing PRs may remain open. For an update you want to test, change its base to `dev` in GitHub and wait for the full checks before merging. Review the dependency changelog for breaking changes and try the affected flows locally; green CI does not replace that review. Keep major/SDK upgrades separate. Nothing merges automatically.

GitHub's security updates, when enabled, still target the default branch and have their own PR limit. The limit above applies only to routine version updates and does not disable security alerts or security updates. Security fixes targeting `release` still need a product version bump; alternatively integrate them through `dev` and promptly prepare a patch release.

Merge dependency changes through the normal release process, including a version bump when they affect shipped code. Finish or recover a pending release before advancing `release` with unrelated maintenance changes: the publisher refuses to promote an obsolete commit.

Run `npm run security:check` and `flutter pub outdated --show-all` before release, and review SDK advisories separately. A clean package audit does not cover the Flutter SDK, Node.js itself or container OS packages.

## Publication and downloads

The publish job downloads artifacts from **the same successful run** and loads the exact tested image archives. It never rebuilds an image. Version and commit OCI labels are checked before upload. Registry image names derive from `GITHUB_REPOSITORY`; there is no hard-coded publisher account.

1. Publish immutable amd64/arm64 version images and their multi-platform manifest. Existing version tags must contain the same tested content; conflicting content is refused.
2. Create a GitHub release **draft** for the checked commit. Upload known assets, then verify names, sizes and available GitHub SHA-256 digests. Unknown draft assets or a different target commit stop the run. Published release assets are never changed.
3. Verify `release` is still the checked commit, then publish. Prereleases stay marked as prereleases and do not become GitHub Latest.
4. Only after the matching release exists, promote its image to `preview` or `stable`. A prerelease never moves `stable`.

Each release includes a deployment ZIP, complete source ZIP, ready-to-use Compose/environment/proxy/updater files, release notes, `release-manifest.json` and `SHA256SUMS.txt`. The manifest binds version, repository, checked commit and artifact hashes. It is an integrity record, not a digital signature. CI provenance is marked separately from local packaging.

New PR commits cancel superseded checks. Release concurrency keeps in-progress runs intact. The publisher checks whether `release` advanced before upload/publication/promotion; an obsolete queued run cannot move the update channel. GitHub and GHCR are separate services, so a version image can exist before its GitHub Release. The channel is the final promotion boundary.

## Retry and recovery

If publication fails, inspect the failed job, draft and registry state. Retry **failed jobs**, reusing the same tested artifacts while they are retained (seven days). A matching published release remains unchanged; the job can complete a missing channel promotion. Do not delete/repoint version tags or replace a published release's files.

Re-running a job uses the original commit's workflow and scripts. A fix to the publisher therefore needs a new `release` run. If the failed run already pushed immutable version images or published a release, investigate that state before rebuilding; a tooling fix does not authorize replacing existing version content.

A complete rebuild can produce different bytes even from the same source commit. Conflicting existing image bytes are refused. If artifacts expired, dependencies changed, or the draft belongs to another commit, investigate and release a new version. If `release` advanced during upload, the draft stays unpublished; inspect it and bump the next shipped release. Do not force an obsolete run to publish.

## Local package inspection

```sh
npm run build
npm run source
npm run release:check
npm run release:test
npm run release:package -- --repository YOUR_OWNER/YOUR_REPOSITORY
```

Artifacts appear under `dist/releases/<version>/`. The command publishes nothing. CI refuses packaging a dirty checkout or mismatched commit. Production publication additionally requires the manifest's CI flag, repository and exact workflow SHA. Container image testing requires Docker; see `scripts/docker-smoke.mjs`.

See [operations](operations.md) for installation and updates.
