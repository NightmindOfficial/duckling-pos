#!/bin/sh
# Linux host only. This never installs anything without --apply.
set -eu
if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
  echo 'Usage: sh update.sh EXISTING_COMPOSE_PROJECT [--apply]' >&2; exit 2
fi
project=$1
case "$project" in ''|*[!a-z0-9_-]*|-*|_*) echo 'Invalid Compose project name.' >&2; exit 2;; esac
apply=${2:-}
if [ -n "$apply" ] && [ "$apply" != '--apply' ]; then echo 'Expected --apply.' >&2; exit 2; fi
file=${DUCKLING_COMPOSE_FILE:-compose.yaml}
[ -f "$file" ] || { echo 'Run in your existing Compose project directory.' >&2; exit 1; }
command -v flock >/dev/null || { echo 'Install flock (util-linux) on the Docker host.' >&2; exit 1; }
exec 9> .duckling-update.lock
flock -n 9 || { echo 'Another update is running.' >&2; exit 1; }
compose() { docker compose -p "$project" -f "$file" "$@"; }
container=$(compose ps --all -q app)
case "$container" in ''|*[!a-f0-9]*) echo 'Expected exactly one existing app container; refusing a new project.' >&2; exit 1;; esac
[ "$(docker inspect --format '{{.State.Running}}' "$container")" = 'true' ] || { echo 'The existing app must be running.' >&2; exit 1; }
old=$(docker inspect --format '{{.Image}}' "$container")
source=$(docker inspect --format '{{index .Config.Labels "org.opencontainers.image.source"}}' "$container")
image=$(compose config --images app)
case "$image" in ghcr.io/*:*) ;; *) echo 'Expected a published GHCR image.' >&2; exit 1;; esac
case "$image" in *@*) echo 'Image is digest-pinned; choose a release tag explicitly before updating.' >&2; exit 1;; esac
docker pull "$image"
target=$(docker image inspect --format '{{.Id}}' "$image")
registry_repo=${image%:*}
digests=$(docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$image")
digest=$(printf '%s\n' "$digests" | while IFS= read -r candidate; do
  case "$candidate" in "$registry_repo"@sha256:*) printf '%s\n' "$candidate"; break;; esac
done)
case "$digest" in ghcr.io/*@sha256:*) ;; *) echo 'No registry digest found; inspect manually.' >&2; exit 1;; esac
if [ "$target" = "$old" ]; then echo 'Already running this image.'; exit 0; fi
# Compare canonical release versions using the current, trusted image's validator.
new_version=$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.version"}}' "$target")
old_version=$(docker inspect --format '{{index .Config.Labels "org.opencontainers.image.version"}}' "$container")
new_source=$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.source"}}' "$target")
[ -n "$source" ] && [ "$source" = "$new_source" ] || { echo 'Image source changed; inspect manually.' >&2; exit 1; }
docker exec "$container" node -e 'const fs=require("node:fs");fs.accessSync("apps/server/dist/maintenance.js");import("./scripts/release/common.mjs").then(({compare})=>{if(compare(process.argv[1],process.argv[2])<=0)throw Error("Refusing downgrade or changed content at the same version")})' "$new_version" "$old_version"
echo "Available: $old_version -> $new_version (downloaded; current service unchanged)."
[ "$apply" = '--apply' ] || { echo 'Run again with --apply to back up and install during a quiet period.'; exit 0; }
# Keep the downloaded image bound even if the moving channel changes meanwhile.
override=$(mktemp "$PWD/.duckling-image.XXXXXX.yaml")
stopped=false
switched=false
cleanup() {
  code=$?
  trap - EXIT HUP INT TERM
  rm -f "$override"
  if [ "$stopped" = true ] && [ "$switched" = false ]; then docker start "$container" >/dev/null || true; fi
  exit "$code"
}
trap cleanup EXIT
trap 'exit 130' HUP INT TERM
compose stop app
stopped=true
# Reuse only the known installation's volumes, with its old executable/schema.
docker run --rm --read-only --tmpfs /tmp --network none --volumes-from "$container:rw" --entrypoint node "$old" apps/server/dist/maintenance.js before-update /data
printf 'services:\n  app:\n    image: %s\n' "$digest" > "$override"
# Once recreation begins, never automatically roll back code/database migrations.
switched=true
docker compose -p "$project" -f "$file" -f "$override" up -d --no-deps --wait --wait-timeout 180 app
echo 'Updated successfully. Reload open browser tabs. Copy the backup to separate storage.'
