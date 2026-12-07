<img src="../../assets/branding/logo.svg" alt="Duckling POS logo" width="88" height="88">

# Duckling Operations

The Flutter/BLoC POS for web and Android, including counter orders, kitchen and the optional pickup display. See the [main README](../../README.md) for installation and the [Android guide](../../docs/android.md) for emulator testing and local builds.

```sh
flutter pub get
flutter analyze
flutter test
flutter build web --release --base-href /operations/ --no-web-resources-cdn --pwa-strategy=none
```

Serve the built output through the Duckling server at `/operations/` so API requests and HttpOnly sessions share its origin. The repository owns synchronization; feature blocs own commands and UI state. Draft persistence and browser-specific actions are adapters. Generated DTOs are refreshed with `npm run contracts` from the repository root.

Android uses the same interface with a server-address setup and encrypted, server-scoped sessions. It is optimized for tablets and supports portrait phones. APK/AAB files are not uploaded to GitHub releases.
