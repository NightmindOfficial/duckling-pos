# Duckling Operations

Flutter/BLoC browser clients for the POS, kitchen and pickup display. See the root README and architecture guide for the full system.

```sh
flutter pub get
flutter analyze
flutter test
flutter build web --release --base-href /operations/ --no-web-resources-cdn --pwa-strategy=none
```

Serve the built output through the Duckling server at `/operations/` so API requests and HttpOnly sessions share its origin. The repository owns synchronization; feature blocs own commands and UI state. Draft persistence and browser-specific actions are adapters. Generated DTOs are refreshed with `npm run contracts` from the repository root.

This release targets web. Native targets and their authentication/packaging are future work.
