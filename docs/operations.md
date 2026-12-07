# Hosting and operating Duckling

## Install a published image

Use a permanent project directory on a Docker host with Compose v2. No Node.js, Flutter, source checkout or release rebuild is needed. From this repository's **Releases** page, either extract the deployment ZIP, or download `compose.local.yaml` and `env.example`. Published files already contain `ghcr.io/<your-owner>/<your-repository>:preview` (release candidates) or `:stable` (stable releases). The publisher fills the address automatically.

For a fresh local evaluation, copy the environment example to `.env` once, then:

```sh
docker compose -f compose.local.yaml up -d --wait
docker compose -f compose.local.yaml logs app
```

Open [localhost:8080](http://localhost:8080). Create your owner using the one-time code from the logs. No default password is shipped. The code is also `/data/.setup-code` until setup succeeds. New installations start with an empty menu, guest ordering disabled and all feature packages switched off. Create a category before adding your first product.

Local mode binds only to `127.0.0.1`. Its built release server uses the local HTTP/cookie configuration; it is not an Internet-facing setup. For tablets/phones and guest access, use HTTPS with a certificate the devices trust. Some browser features require a secure context; changing the bind address alone does not provide HTTPS.

For Portainer, Dockge, NAS Docker project managers or another existing UI, import the downloaded Compose file and load the `.env` values in that project's configuration. Use its pull/redeploy action for updates. Keep the existing project/stack name and verify the same volume remains mounted at `/data`. Do not create a second project to update the first one. These are ordinary Compose files; there is no integration-specific Docker socket in the app.

## HTTPS with Caddy

Use the deployment ZIP so `compose.yaml` and `deploy/Caddyfile` keep their relative paths. Set `DOMAIN=coffee.example.com` in `.env`, point DNS to the host and make ports 80/443 reachable for Caddy's certificate issuance. Then:

```sh
docker compose up -d --wait
docker compose logs app
```

Open `https://coffee.example.com`. This configuration exposes Caddy while the application remains on the private container network, with production HTTPS validation, secure cookies and one trusted proxy hop.

A local host must remain reachable by that hostname from the cafe network if operation during an Internet outage is required. Configure local DNS accordingly. For an existing trusted reverse proxy/tunnel, adapt the proxy/network deployment deliberately: the external `PUBLIC_ORIGIN`, secure cookies and trusted proxy count must match. Do not expose the application port directly to the Internet.

Use separate browser profiles/devices for staff, guests and the pickup display; signing in or redeeming a link changes that profile's session.

## Images and configuration

| Setting          | Meaning                                                                                         |
| ---------------- | ----------------------------------------------------------------------------------------------- |
| `DOMAIN`         | Hostname for the HTTPS Compose file; required there                                             |
| `HOST_BIND_IP`   | Local Compose host bind; default `127.0.0.1`                                                    |
| `HOST_PORT`      | Local Compose host port; default `8080`                                                         |
| `PUBLIC_ORIGIN`  | Local Compose browser origin; default `http://localhost:8080`; match the actual address/port    |
| Image in Compose | Literal GHCR address generated for your repository; use `stable`, `preview` or an exact version |

HTTPS mode derives its origin and secure cookies from `DOMAIN`; local-only HTTP settings do not override it. `deploy/.env.example` is the Docker template; the root `.env.example` is for Node/Vite development. A running container uses `/data` for SQLite, media, secrets and backups, independently of the host's source `data` folder.

Use `stable` for published stable versions and `preview` for release candidates. To switch channels, change the image suffix in your installed Compose file during an intentional update. Use an exact published version, such as `:1.0.0`, to pin. Version tags are never republished with different content. Moving channels are promoted only after their matching GitHub Release is published.

## Updates

Released Docker images check for updates automatically in the background. Administration shows a notice when a newer version is ready; **Settings → System** shows the installed version, channel, last successful check, release notes and **Check for updates**. The first check starts after boot without delaying startup, then repeats hourly. Manual checks share a server-wide one-minute cooldown. A release is offered only after its published version image matches the moving GHCR channel. Stable checks exclude prereleases; preview checks follow prereleases. Failed checks retain the last verified result and do not interrupt ordering.

The image carries its publishing repository, so no GitHub token or repository setting is needed for public releases. Both the GitHub repository/releases and GHCR package must be public, with outbound HTTPS access to `api.github.com` and `ghcr.io`. Source development stays offline unless `UPDATE_REPOSITORY=OWNER/REPOSITORY` is explicitly configured. Optional Docker `.env` controls: `UPDATE_CHECKS_ENABLED=false` disables checks; `UPDATE_CHANNEL=stable` or `preview` overrides the inferred channel; `UPDATE_REPOSITORY` overrides the image's repository. If you change the image channel in Compose, align `UPDATE_CHANNEL` with it. Existing deployments need no new mandatory variables.

An update notice does not install anything. Use the existing Docker UI/Compose project or the guarded host script below. For an exact version pin, explicitly change the Compose image tag to the desired version before pulling; pulling the old pinned tag does not upgrade it.

1. Read the release notes, including new/changed environment variables. Finish active orders and stop taking orders on all devices for the maintenance window.
2. Download an admin backup and copy it to storage outside the Docker host. Keep the current image version so its backup can be restored with matching code.
3. In your existing Docker UI use **pull + recreate/redeploy**, or run in the same directory/project:

   ```sh
   docker compose pull
   docker compose up -d --wait
   ```

   Add `-f compose.local.yaml` to both commands for local mode. Pull/up is the normal update route; restarting a container does not install a new image. Named volumes survive recreation. See [Compose up](https://docs.docker.com/reference/cli/docker/compose/up/).

4. Confirm `/health` and `/api/v1/info`, login, the menu and an example order. Reload open browser tabs after the server changes.

Keep your `.env`, Compose project name and `duckling-data` volume. Never run `docker compose down -v` as an update step: it deletes the database volume. Pulling a channel does not overwrite your Compose/environment files or install new template settings. Apply documented configuration changes yourself. The first GHCR package must be made public by the maintainer; a private package requires authentication.

### Guarded Linux host updater

Starting with rc.6, the downloaded `update.sh` offers an optional guarded update. Requirements: Docker Compose v2, POSIX shell and `flock` (util-linux). Run it from your **existing** deployment directory with its actual Compose project name (visible in your Docker UI or `docker compose ls`):

```sh
# Check/download only; no service stop or installation:
sh update.sh YOUR_EXISTING_PROJECT
# Explicitly install in a maintenance window:
sh update.sh YOUR_EXISTING_PROJECT --apply
# Local Compose variant:
DUCKLING_COMPOSE_FILE=compose.local.yaml sh update.sh YOUR_EXISTING_PROJECT --apply
```

The script validates the existing container/source/version, refuses downgrades or different bytes at the same version, downloads the candidate and binds its registry digest. With `--apply`, it stops the old app, exclusively checks for unfinished orders using the **old image**, and backs up the old schema/media before any new migrations. If that check/backup fails, the old container is restarted without replacing it. New orders cannot arrive while the app is stopped. The backup path is printed; copy that ZIP to separate storage.

Once replacement begins, no automatic code/database rollback occurs: migrations may have run. A failed health wait leaves the new state available for inspection. Check logs and restore deliberately using the matching backup/image if needed. This is a brief maintenance update, not a zero-downtime deployment. Clients show reconnect UI during the interruption.

There is no scheduling by default. You may explicitly schedule the `--apply` command on the host, but it still refuses unfinished orders. The app never receives a Docker socket. The script uses one Compose file (choose with `DUCKLING_COMPOSE_FILE`); deployments with custom multi-file overlays should use their own reviewed pull/redeploy procedure. Initial upgrades from rc.5 lack the new image labels/CLI: use an admin backup and manual pull/redeploy once before using the helper.

## Upgrade an existing source-built Docker installation

Preserve the previous service keys (`app`, `proxy`) and volume keys (`duckling-data`, `caddy-data`, `caddy-config`) and the **same project name**. Download the release's Compose files instead of the repository placeholders; retain your `.env`. Back up via admin before the first switch from a locally built rc.5 image to GHCR. Pull and redeploy; confirm setup is **not** requested again. If it is, stop and check the volume/project mapping rather than creating another owner.

For ongoing source builds, add the optional overlay:

```sh
# Local evaluation from a complete source checkout:
docker compose -f compose.local.yaml -f compose.build.yaml up -d --build --wait
# HTTPS from a complete source checkout:
docker compose -f compose.yaml -f compose.build.yaml up -d --build --wait
```

The generated deployment ZIP intentionally contains no local-build dependency. Custom source-built images must bundle the exact corresponding source at `/source.zip` or an equivalent `SOURCE_URL`.

The source build uses a verified official x64 Flutter SDK. ARM build hosts need Buildx with x64 emulation for that build stage. Published ARM64 images run natively and need no emulation.

## Daily use

1. In **Admin → Products**, create a category first, then add products, availability, options and images. New installations have an empty menu. Prices are stored even while hidden in free mode.
2. In **Admin → Access**, choose whether guests need an invitation or may open the menu publicly. Public access and guest ordering are initially disabled. Use **Copy link** to copy an active invitation again. Older rc.1 entries offer **Renew and copy link**, which invalidates their old URL. Revoke old invitations when appropriate.
3. Open `/operations/` on the POS device. **Orders** accepts/rejects requests and shows status, cancellation and receipt actions. **Kitchen** advances preparation and collection, and can cancel preparation orders.
4. Create a display pairing link in **Admin → Settings** or directly on **POS → Pickup display → Pair a display**. Open it on the display device within ten minutes. It is single-use and grants read-only pickup access. Revoking displays in administration invalidates all paired display sessions. Fullscreen hides POS navigation until you leave fullscreen.
5. Sound is enabled by default. The first click/touch/key press unlocks it when the browser blocks autoplay. The speaker control shows the state and can mute or unlock audio. New orders also generate a toast while the POS is taking another order.
6. Mark ready orders collected to remove them from the pickup board.

Closing guest ordering does not block staff POS orders. Disabling prices affects future orders; existing confirmations retain the pricing mode and currency they had when submitted. Product edits apply to future orders and require stale carts to be reviewed.

No payment is collected or recorded. Printed documents are order confirmations, not payment receipts. Payment providers, fiscal cash-register functions and thermal-printer integrations are outside this release.

## Backup and restore

Duckling checks at startup and hourly, creating a backup when the last successful backup is at least 24 hours old. Backups are retained for seven days in `/data/backups`; an admin can also download an on-demand ZIP. Copy these backups to separate storage using your own backup tooling. Backups contain all café data, credentials and capability secrets, so keep them private.

Restore using the same image version that created the backup, with the app stopped. For the default Compose volume, first copy the ZIP into `/data/backups` while the app is running, or use a temporary maintenance container with the same volume.

```sh
docker compose cp ./duckling-backup.zip app:/data/backups/restore.zip
docker compose stop app
docker compose run --rm --no-deps app node apps/server/dist/restore.js /data/backups/restore.zip /data --in-place
docker compose up -d app
```

The restore command rejects a running server, unexpected ZIP paths, duplicates, oversized archives, invalid databases and newer migrations. It holds the data-directory lock throughout validation and replacement. The old database and images are preserved inside the volume under a recovery directory. Restore always works in place, so mounted volumes do not need to be renamed; `--in-place` is accepted as an explicit description of this mode. Test restoration before depending on your backup process.

For local source development:

```sh
npm run restore -w @duckling/server -- /absolute/path/backup.zip /absolute/path/data
```

## Troubleshooting

- `/health` confirms database connectivity; the proxy waits for app health. Browser clients use `/api/v1/health` through the API proxy. Both return JSON and are outside the API request budget.
- A persistent development connection dialog: restart `npm run dev` after Vite configuration changes, then reload. `/api/v1/health` on the browser's origin must return `{"ok":true}`, not SPA HTML. An OS offline flag alone does not prove a local/LAN server is unreachable.
- `docker compose logs --tail=100 app` shows faults. Do not include credentials, setup codes, private tracking URLs or customer data in reports.
- A saved cart is not a confirmed order. For an uncertain checkout use **Check order again**, which reuses its original idempotency key.
- Keep SQLite on local disk, not a network filesystem. A lost connection stops confirmed actions and the UI reconnects automatically.
- A failed migration/start needs logs and the pre-update backup. An older image alone is not a rollback for a newer database schema.
- `SOURCE_URL` defaults to the exact source archive bundled into the image. Rebuild that archive after source changes.

## Daily operations

Under **POS → Controls**, staff can pause guest ordering and keep the current device's display awake. The screen-awake preference is stored on that device and applies while the signed-in POS is visible; switching apps or signing out releases it. Browser support requires a secure context (HTTPS, or localhost for development). On phones, administrators can also open administration here.

Category availability can be switched in **Administration → Products → Categories**, or **POS → Availability → Categories**. Pausing a category blocks all of its products without overwriting their individual availability or ordering periods. Duplicated products start unavailable.

**Settings → Order acceptance** shows public ordering and invitation-link policies side by side. Invitations follow the public rules until sharing is switched off. Each audience can have its own manual/automatic mode, schedule and outside-schedule behavior. When public access is disabled, only invitation rules are shown. Opening hours appear in the guest menu header. The global guest-ordering switch pauses both audiences. Guest-menu orders follow these rules even when a team member is signed in; direct POS orders are confirmed by the barista when submitted. Staff logins expire after 12 hours.

**Settings → Preparation estimates** shows the measured average from preparation start to first ready status for ready/completed orders. It can be copied into the target service time. This observed average includes complex orders and workload; it is a reference rather than a prediction for every order.

## Promo codes

Enable **Settings → Feature packages → Prices → Promo codes**, save settings, then choose **Manage promo codes**. This opens a dedicated settings section under **Feature packages**. Codes are case-insensitive. Choose a fixed amount or percentage, minimum basket value, maximum deduction, redemption limit, optional start/end, eligible products or whole categories, order methods and invitations. Category scopes include future products; confirmed orders retain their original eligibility snapshot. Each code can allow or prevent combination with other promo codes. Optional guest product badges and automatic application both default to off. Automatic codes are added when all conditions are met and cannot be removed by customers; the server enforces them independently of the client. This restriction does not affect manual or automatic order-method discounts. Dates entered in administration use the administrator device's timezone; the server stores UTC. An invitation-only code cannot be redeemed by a public guest or a direct POS order.

The minimum uses the complete basket value before discounts; product restrictions limit the deduction to those product positions, including selected options. Automatic codes apply first and remain selected. Manual codes then apply in the displayed order, each to the remaining eligible amount. A conflicting manual code is rejected with the name of the code that prevents combination; it never silently displaces an automatic code. Then the automatic order-method discount applies, followed by manual position discounts and the manual order discount. The automatic discount can target either dine-in or takeaway orders. Deductions cannot make a position or order negative.

In the POS, the promo icon beside manual discounts opens a dropdown of active codes. Inapplicable codes are disabled with a specific reason. Products with eligible product-specific offers show a small percent indicator; their configurator offers automatic application, switched on by default for applicable codes. Guests can enter codes below the order note directly in the cart, or during order review, and can remove manual codes individually. Product-specific reductions appear at the matching basket positions; general reductions appear above the total. The order method can already be chosen in the cart, making its automatic discount visible immediately. Opted-in product offers show a promo badge and can be selected in the product configurator. Category offers show that badge beside the category heading in the guest menu; the POS continues to mark the individual cards. Private codes and invitation-ineligible offers are not published in the guest catalog.

Quotes do not consume redemptions. Submitting an order reserves one use of each effective code atomically, including orders awaiting acceptance. A code below its minimum or for another order method can stay selected without blocking checkout: a progress bar shows the amount still needed and a warning identifies the required method. Dormant codes grant no reduction, consume no use and do not appear on the receipt. Cancelled or declined orders release those uses; collected orders continue to count. Existing orders retain snapshots of the original offers when codes are changed, expire or are deleted. Editing recalculates those offers without consuming another use; removing a code releases its use. If an edited basket no longer qualifies, the affected code becomes dormant. Becoming effective again reserves a use subject to the redemption limit. Later approved additions recalculate the retained offers once across the combined order. Existing single-code orders and redemption counts are preserved during upgrades.

Deleting a code prevents new redemptions but preserves order history. Previously used code names remain reserved. After changing the business currency, save any codes again before offering them in the new currency. Code conditions are always validated on the server.

When guest ordering closes, the guest cart, selected method and codes are cleared and the cart sidebar is hidden. In the POS, removing the final position also clears selected codes.

Cancellation presets, including **Test order**, share the API validation definitions. Selecting a preset still requires confirmation and performs a normal cancellation recorded in order history.
