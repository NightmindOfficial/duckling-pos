# Releasing Duckling POS

Merge a checked version into **`release`** to publish it. The workflow creates the Git tag, GitHub Release, deployment downloads and GHCR images. A push to `dev` alone does not publish.

## Prepare a version

1. Finish changes on `dev` or a feature branch, including dependency updates.
2. Set a new version with `npm run version:set -- VERSION`. This updates workspaces, lockfile, contracts version, Flutter version/build, README shield and source-build tag. Skip this step if the intended, unpublished version is already set.
3. Write the matching `CHANGELOG.md` section, covering changes since the last published release and upgrade instructions. Unpublished development candidates do not need separate release notes.
4. If schemas or the product version changed, run `npm run contracts`, then format `apps/operations/lib/core/generated` with the selected Dart SDK. Commit the generated files.
5. Run the [verification checks](verification.md). For Android changes, also try a physical device; emulator Debug timings do not predict release performance.
6. Commit and push, then open a PR targeting `release`. Wait for **CI gate** and review the result before merging.

All components share one SemVer product version. Compatible features increment the minor version; fixes increment the patch; incompatible API or deployment changes require a major version. Flutter's numeric build increases separately. Published versions and image contents are immutable.

## Publish a preview

Use a prerelease version such as **`1.1.0-rc.3`**. Keep that version while it remains unpublished. Further changes after publication need a new version, such as `1.1.0-rc.4`.

After merging into `release`, the workflow validates the final commit, builds and tests both image architectures, then publishes:

| Artifact                       | Preview example                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------ |
| Git tag and GitHub prerelease  | `v1.1.0-rc.3`                                                                                    |
| Immutable multi-platform image | `ghcr.io/nightmindofficial/duckling-pos:1.1.0-rc.3`                                              |
| Moving image channel           | `ghcr.io/nightmindofficial/duckling-pos:preview`                                                 |
| Downloads                      | Deployment ZIP, source ZIP, Compose files, environment template, updater, manifest and checksums |

No manual tag or GitHub draft is required. The preview does not move `stable` or become GitHub's Latest stable release. Do not advance `release` again while publication is still running.

Confirm **Publish tested artifacts** succeeded. Check the prerelease, downloads and an anonymous image pull before asking users to update. Android APKs/AABs are not uploaded to GitHub; [Android bundles](android.md#local-release-bundle) are built locally and uploaded to Play Console separately.

```mermaid
flowchart LR
    dev["Commit on dev"] --> pr["PR to release"]
    pr --> gate["CI gate"]
    gate --> merge["Merge"]
    merge --> checks["Validate final commit and images"]
    checks --> publish["Publish version and downloads"]
    publish --> channel["Advance preview or stable"]
```

## Publish stable after a preview

Keep the tested feature changes, set `npm run version:set -- 1.1.0`, write stable notes, remove the README preview notice and regenerate contracts. Merge through the same PR checks. This publishes a new stable release and advances `:stable`; the RC remains available unchanged.

Changing the RC's GitHub prerelease checkbox leaves its embedded version, Docker images and deployment downloads unchanged. Use a new stable version instead. Preview installations remain on `:preview` until their administrator switches the image tag. Move them to the matching stable release rather than downgrading to an older stable database schema.

## CI and publication

PRs targeting `release`, `dev` or `development` run validation. Pushes to `release` and manual **Run workflow** runs also validate; only a `release` push/manual run can publish. Development pushes with an open PR update that PR's checks, without a second branch run. Git tags do not trigger another pipeline.

CI checks release metadata, TypeScript, unit/integration tests, generated contracts, formatting, dependency advisories, Flutter analysis/tests, Android compilation and browser flows. Both Linux `amd64` and `arm64` images are tested for startup, persistent restart and backup/restore. Write permissions are confined to the publishing job, which uses `GITHUB_TOKEN`.

Publication uses the exact tested image archives from the same run. It uploads immutable version images, verifies a draft's downloads and publishes the GitHub Release before promoting the moving image channel. Update notices require the release and promoted GHCR digest to agree. The image includes `LICENSE`, `NOTICE` and its corresponding source archive.

## Retry a failed publication

Inspect the failed job, draft and registry state, then rerun **failed jobs** while the original artifacts remain available (seven days). A successful rerun can finish a missing channel promotion without changing a published release.

A rerun uses the original commit's workflow and scripts. A publisher fix therefore needs a new `release` run. If immutable images or a release already exist, investigate before rebuilding; rebuilding the same commit can produce different bytes. Never delete or overwrite a published version to make a retry pass. Use a new version if the original artifacts cannot be recovered safely.

## Inspect downloads locally

After building the clients and server:

```sh
npm run source
npm run release:check
npm run release:test
npm run release:package -- --repository NightmindOfficial/duckling-pos
```

Files appear under `dist/releases/<version>/`. This publishes nothing. Local packages are inspection artifacts; only CI packages are bound to a clean, checked publishing commit. The manifest records version, repository, commit and SHA-256 hashes; it is not a digital signature.

## Dependency maintenance

Dependabot groups routine minor/patch updates monthly, targeting `dev`. Review changes, wait for checks, and try affected flows before merging. Major or SDK upgrades need separate review. Integration PRs do not require a product-version bump; the release PR does when shipped content changed.

GitHub security updates can still target the default branch (`release`). Integrate those through `dev` and prepare a prompt patch release, or include the required version bump in their release PR. Dependency audits do not cover the Flutter SDK, Node runtime or container OS.
