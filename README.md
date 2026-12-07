<div align="center">

<img src="assets/branding/logo.svg" alt="Duckling POS logo" width="128" height="128">

# Duckling POS

Self-hosted ordering for cafés and home coffee bars.

Take orders at the counter or through a guest link, prepare them at the bar, and let guests follow their order in the browser.

[![License: Source-available](https://img.shields.io/badge/license-Source--available-176b53)](LICENSE)
[![Version](https://img.shields.io/badge/version-1.1.0--rc.2-176b53)](CHANGELOG.md)
[![Release downloads](https://img.shields.io/github/downloads/NightmindOfficial/duckling-pos/total?label=release%20downloads&color=176b53)](https://github.com/NightmindOfficial/duckling-pos/releases)
[![Docker](https://img.shields.io/badge/Docker-amd64%20%7C%20arm64-2496ED?logo=docker&logoColor=white)](docs/operations.md)
[![Flutter](https://img.shields.io/badge/Operations-Flutter%20%2F%20BLoC-02569B?logo=flutter)](apps/operations)

[**Install**](#install) · [**First setup**](#first-setup) · [**Screens**](#screens) · [**Updates**](#updates) · [**Help**](#help)

</div>

<a href="docs/screenshots/readme/pos-light.png">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/readme/pos-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/readme/pos-light.png">
    <img src="docs/screenshots/readme/pos-light.png" alt="The POS with a café menu, product categories and an order in the basket" width="1440">
  </picture>
</a>

_An example café in Duckling POS. Your name, logo, colours and menu are configurable. Click any screenshot to open it at full size._

[Light POS](docs/screenshots/readme/pos-light.png) · [Dark POS](docs/screenshots/readme/pos-dark.png)

## Install

You need **Docker with Compose v2** and a current browser. Images support Intel/AMD and ARM64 hosts. One installation serves one café and its preparation queue; your data stays on your Docker host.

1. Open [**Releases**](https://github.com/NightmindOfficial/duckling-pos/releases/latest) and download the **deployment ZIP** from the latest stable release's assets.
2. Extract it into a permanent folder. The download includes the ready-to-use Docker configuration.
3. Choose a setup below. Copy `.env.example` to `.env` once; keep your own `.env` for later updates.

<details open>
<summary><strong>Try it on this computer</strong></summary>

Run these commands in the extracted folder:

```sh
cp .env.example .env

docker compose -f compose.local.yaml up -d --wait
docker compose -f compose.local.yaml logs app
```

Open **[localhost:8080](http://localhost:8080)**. The application logs contain the one-time setup code for creating your owner account.

This setup is reachable on the computer running Docker. For phones, tablets or a NAS, use an HTTPS address as described below.

</details>

<details>
<summary><strong>Use a hostname with HTTPS</strong></summary>

Point a hostname such as `coffee.example.com` at your Docker host and make ports 80 and 443 available to the included Caddy proxy.

```sh
cp .env.example .env
```

Set `DOMAIN=coffee.example.com` in `.env`, then start the installation:

```sh
docker compose up -d --wait
docker compose logs app
```

Open **`https://coffee.example.com`** and use the setup code from the logs to create your owner account.

Using an existing reverse proxy or tunnel? Follow the [hosting guide](docs/operations.md#https-with-caddy) for the public address, cookies and proxy configuration.

</details>

**NAS, Portainer or Dockge:** import the release's Compose configuration into your Docker manager. The [hosting guide](docs/operations.md) covers persistent storage, HTTPS and updates for existing projects.

## First setup

1. **Add your café details.** In administration, open **Settings → Business details** for your café name and logos, then **Appearance** for colours and screen layouts.
2. **Set up the menu.** New installations have an empty menu. Under **Products**, create a category first, then add products, options and photos.
3. **Choose how to accept orders.** **Settings → Order acceptance** supports manual acceptance, automatic acceptance and schedules.
4. **Open the POS.** Use **New order** for counter orders, **Orders** to accept guest requests, and **Kitchen** to prepare and hand over orders.
5. **Choose guest access.** Under **Access**, create personalized invitation links or enable public menu access. Switch on guest ordering when you are ready. Each guest gets a tracking link after ordering.

Under **Settings → Feature packages**, enable prices, for-here/takeaway choices or the pickup display when you need them. All packages are off on new installations. Interfaces are available in English and German.

**Android POS:** the native app includes counter orders, orders, kitchen and the optional pickup display. Enter your server's HTTPS address, then use your existing staff login or PIN. [Android builds and Play Console setup](docs/android.md).

```mermaid
flowchart LR
    counter["Counter · POS"] --> kitchen["Kitchen"]
    guest["Guest link"] --> acceptance["Accept order"]
    acceptance --> kitchen
    kitchen --> ready["Ready for pickup"]
    ready --> collected["Collected"]
    kitchen -.-> tracker["Guest tracker"]
    ready -.-> tracker
    ready -.-> display["Pickup display · optional"]
    classDef highlight fill:#e5eee8,stroke:#275e52,color:#173b30
    class ready highlight
```

Guest acceptance can be automatic or handled by the barista. Guests can edit pending orders; during preparation they can request additions for the barista to approve.

## Screens

<table>
  <tr>
    <td width="50%">
      <a href="docs/screenshots/readme/guest-menu.png"><img src="docs/screenshots/readme/guest-menu.png" alt="English guest menu with Signature Picks, categories and a basket" width="720"></a>
      <br><strong>Guest ordering</strong><br>Product options, notes and a saved basket.
    </td>
    <td width="50%">
      <a href="docs/screenshots/readme/kitchen.png"><img src="docs/screenshots/readme/kitchen.png" alt="English kitchen view with orders in preparation and ready for pickup" width="720"></a>
      <br><strong>Kitchen</strong><br>Preparation times, order notes and handover controls.
    </td>
  </tr>
  <tr>
    <td width="50%">
      <a href="docs/screenshots/readme/tracking.png"><img src="docs/screenshots/readme/tracking.png" alt="English order tracker showing preparation progress and order details" width="720"></a>
      <br><strong>Live tracking</strong><br>Each guest follows their own order.
    </td>
    <td width="50%">
      <a href="docs/screenshots/readme/pickup-display.png"><img src="docs/screenshots/readme/pickup-display.png" alt="English pickup display showing preparing and ready order codes" width="720"></a>
      <br><strong>Pickup display</strong><br>A paired, read-only screen for the room.
    </td>
  </tr>
</table>

<details>
<summary><strong>Phone ordering and menu management</strong></summary>

<table>
  <tr>
    <td width="30%">
      <a href="docs/screenshots/readme/guest-mobile.png"><img src="docs/screenshots/readme/guest-mobile.png" alt="The English guest basket on a phone" width="260"></a>
      <br><strong>On a phone</strong><br>The same ordering interface, sized for touch.
    </td>
    <td width="70%">
      <a href="docs/screenshots/readme/administration.png"><img src="docs/screenshots/readme/administration.png" alt="English product administration with categories, availability and Signature Picks switches" width="900"></a>
      <br><strong>Administration</strong><br>Manage products, options, opening hours and branding.
    </td>
  </tr>
</table>

</details>

## Updates

Docker installations announce available updates in administration. **Settings → System** shows the installed version, release notes and a manual update check. Installation happens on your Docker host.

1. Pause guest orders under **POS → Operations controls**, then finish the queue.
2. Download a backup under **Settings → System** and keep a copy outside the Docker host.
3. Use **pull and redeploy** in your Docker manager, or run the commands for your setup:

<details>
<summary><strong>HTTPS deployment</strong></summary>

In your existing installation folder:

```sh
docker compose pull
docker compose up -d --wait
```

</details>

<details>
<summary><strong>Local deployment</strong></summary>

In your existing installation folder:

```sh
docker compose -f compose.local.yaml pull
docker compose -f compose.local.yaml up -d --wait
```

</details>

Keep the same project name, data volume and `.env`. Reload open browser tabs after updating and check a test order. The [update and recovery guide](docs/operations.md#updates) also covers pinned versions, restoration and the optional guarded Linux updater.

## Before using it in a café

<details>
<summary><strong>Payments, receipts and printers</strong></summary>

Version 1.1.0-rc.2 handles ordering, preparation and pickup. It does not process payments or provide fiscal cash-register functions. Receipts are printable order confirmations; direct thermal-printer integration is not included.

</details>

<details>
<summary><strong>Devices and connectivity</strong></summary>

POS, kitchen, guest ordering and pickup displays run in the browser. The native Android app includes the complete POS; administration and guest ordering remain browser-based. An iOS app is not included.

Devices need a connection to your server. Guests and staff can use phones, tablets or computers over HTTPS. For operation during an Internet outage, make sure your café devices can still reach the server through the configured hostname; see the [network setup](docs/operations.md#https-with-caddy).

</details>

## Help

- **Installation, backups and recovery:** [Hosting guide](docs/operations.md).
- **Menu, branding and ordering settings:** [Customization guide](docs/customization.md).
- **What changed:** [Changelog](CHANGELOG.md).
- **Something went wrong:** [Open an issue](https://github.com/NightmindOfficial/duckling-pos/issues) with your version, installation method and steps to reproduce it.
- **Security reports:** [Security policy](SECURITY.md).

## For developers

[Contributing](CONTRIBUTING.md) covers permissions and checks. See [architecture](docs/architecture.md) for the code structure and [releasing](docs/RELEASING.md) for the `release` branch workflow.

<details>
<summary><strong>Run from a checkout</strong></summary>

Use Node.js 26, npm and Flutter 3.50.1 / Dart 3.14.0.

```sh
npm ci
cp .env.example .env
npm run build -w @duckling/contracts

cd apps/operations
flutter pub get
flutter build web --release --base-href /operations/ --no-web-resources-cdn --pwa-strategy=none
cd ../..

npm run dev
```

Open [localhost:5173](http://localhost:5173). React and the backend reload during development. After changing the Flutter POS, run `npm run build:pos` and reload its browser tab. The root `.env.example` is for source development; release downloads have their own Docker environment template.

For testing on a tablet on the same network, run `PUBLIC_ORIGIN=http://<computer-LAN-IP>:5173 npm run dev:lan` in Bash and open that address on the tablet. Keep this development server on your trusted local network.

For native Android testing, start a tablet emulator in Android Studio and run `npm run dev:android` alongside `npm run dev`. The app uses `http://10.0.2.2:5173` to reach the development server. An optional `FLUTTER_ROOT` in the ignored `.env.local` selects a project-specific SDK. See the [Android guide](docs/android.md) for emulator setup and local AAB builds.

</details>

## License

Unmodified self-hosting is permitted for personal and business use, including your own branding, menu and settings. Code modifications, redistribution and reuse require written permission under the [Duckling POS Source-Available License](LICENSE). Third-party licenses and earlier grants remain unaffected; see [NOTICE](NOTICE).
