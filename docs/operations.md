# Operating Duckling

## Production with Docker Compose

Install Docker Engine and Compose on your own Linux host. Point a hostname to that host and make ports 80 and 443 reachable for Caddy's certificate issuance. A local host must remain reachable by that same hostname inside the café network if local operation during an Internet outage is required; configure local DNS accordingly.

Copy `.env.example` to `.env` and set `DOMAIN=coffee.example.com`. The production Compose file sets the HTTPS origin and secure cookies from this hostname. Then run:

```sh
docker compose up -d --build
docker compose logs app
```

Open `https://coffee.example.com`. The first-run page asks for the one-time setup code from the app logs and an owner username/password. The code is also in `/data/.setup-code` until setup succeeds. A small editable starter menu is installed with the owner account. Setup cannot run again while an owner exists.

Use separate browser profiles/devices for staff, guests and the pickup display. Signing in or redeeming a link changes the session in that browser profile.

## Local evaluation

```sh
docker compose -f compose.local.yaml up -d --build
docker compose -f compose.local.yaml logs app
```

Open `http://localhost:8080`. This configuration binds only to loopback and deliberately uses non-secure local cookies. It is for local evaluation, not an Internet-facing endpoint.

## Daily use

1. In **Admin → Menu**, edit categories, products, availability, options and images. Prices are stored even while hidden in free mode.
2. In **Admin → Invitations**, create a link and copy it immediately. Use **Copy link** in the invitation list to copy an active link again. Older rc.1 entries offer **Renew and copy link**, which invalidates their old URL. Revoke old invitations when appropriate.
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

## Updates and troubleshooting

- Back up before updating. Rebuild with the chosen Git release tag, then `docker compose up -d --build`.
- `/health` confirms database connectivity; the Compose proxy waits for the app to become healthy. Browser clients use `/api/v1/health` through the API proxy. Both return JSON and are exempt from the API request budget.
- If a connection dialog persists during development, restart `npm run dev` after updating the Vite configuration, then reload the browser. Opening `/api/v1/health` on the same browser origin must return `{"ok":true}`, not the application's HTML. An OS/browser offline indicator alone does not prove that a local/LAN server is unreachable.
- Logs describe server faults without request bodies, cookies or tracking tokens. Order changes have an audit trail visible through the admin API.
- A saved cart is not a confirmed order. When a checkout response is uncertain, use **Check order again**; it safely reuses the original request.
- A lost server connection stops new confirmed actions. Keep the server's data volume on local disk, not a network filesystem.
- `SOURCE_URL` defaults to `/source.zip`, the source archive bundled into the image. Rebuild the image after modifying source so the downloadable archive matches the running version.
