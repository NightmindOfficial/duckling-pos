# README screenshots

The main README uses these English screenshots from the production web builds with isolated sample data. The example business and its menu are not installed as defaults.

| View           | Image                                                                      |
| -------------- | -------------------------------------------------------------------------- |
| POS            | [Light](readme/pos-light.png) / [Dark](readme/pos-dark.png)                |
| Guest menu     | [Desktop](readme/guest-menu.png) / [Phone basket](readme/guest-mobile.png) |
| Kitchen        | [Preparation board](readme/kitchen.png)                                    |
| Tracking       | [Guest order](readme/tracking.png)                                         |
| Pickup display | [Paired screen](readme/pickup-display.png)                                 |
| Administration | [Products](readme/administration.png)                                      |

## Refresh

```sh
npm run build:pos
npm run build
npx playwright install chromium
npm run docs:screenshots
```

The capture script starts its own server and temporary database, writes only the eight README images, then removes its sample data. It does not use a running development or production installation. Review the images before committing, especially after changes to navigation, typography or branding.
