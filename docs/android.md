<img src="../assets/branding/logo.svg" alt="Duckling POS logo" width="88" height="88">

# Android POS

The Android app connects to your own Duckling POS server. It includes the complete operations interface: counter orders, orders, kitchen and, when enabled, the pickup display. Administration and guest ordering open in the browser.

On first launch, enter the business web address provided by your administrator. The app checks it before opening the team login. Addresses entered without a scheme use HTTPS. The welcome page includes connection guidance and a link to this guide. A fresh release installation starts with an empty address; the emulator address and red development notes appear only in debug builds. Saved development HTTP addresses are not prefilled or automatically connected in a release build.

PIN login uses a keypad that fits phone portrait, phone landscape and tablet layouts. It keeps the operating system keyboard closed and submits after six digits. Configured basket items can be reopened with the edit icon; saving replaces that position and consolidates identical configurations.

- Application ID: `dev.nightmind.ducklingpos`.
- Launcher name: **Duckling**. The product and store name remain **Duckling POS**.
- Android plays the intro in a native startup view while Flutter initializes. The system splash uses the same background without first revealing the finished logo. The intro includes an animated Duckling POS wordmark, continues with the loading loop if needed, and fades into the ready interface. Launcher artwork respects the adaptive-icon safe area; system icon masks and themed-icon colours remain controlled by Android.
- Android 7.0 / API 24 or newer; targets Android 16 / API 36.
- Enter the server's HTTPS origin, for example `https://pos.example.com`, without `/operations/`.
- Sign in with an existing staff account or six-digit PIN. Initial owner setup happens in the browser.
- The session is encrypted on the device and scoped to the selected server. Change the address from the account menu or Operations controls; the new address is checked before switching. Cancelling keeps the current session and basket. Confirming a server change clears the POS cart and requires sign-in on the new server.
- The app needs an active connection. Notifications and order sounds run while the POS is open; background push notifications are not included.
- Receipts open inside the app using Android WebView. Both the receipt's Back button and the system Back gesture close that view and return to the POS. Print opens Android's print preview, including Save as PDF when available. Tracking opens in the browser. Both use a link scoped to that order. Administration uses a separate browser login; the app never copies your staff session into the browser.

## Test on an emulator

The POS is designed for tablets, with phone portrait supported as well. Landscape tablets keep the menu and cart next to each other. Phone navigation shows icons and badges with accessible names and tooltips, without wrapping text labels. Narrow windows and portrait tablets open the cart separately; phones use a full-screen cart with a close button.

Phone product configuration uses the full screen. Options and notes scroll while the quantity and confirmation controls remain reachable above the keyboard. Compact carts scroll notices, positions and notes together; expandable warnings leave room for the ordered items. System bars are handled edge to edge, with one safe inset for the display cutout.

The intro runs once while Flutter and server data initialize in parallel. Once both the intro and initialization are finished, the loading loop stops immediately and the interface fades in. The outlined two-colour wordmark does not need a font download. Debug Logcat entries under `DucklingStartup` report first intro frame, intro completion, application readiness and the end of the fade.

Use Flutter **3.50.1**, Android Studio with the Android SDK, and Java 21 or newer supported by Gradle. Select that Flutter SDK in your IDE and put its `bin` directory on your terminal's PATH. No upload key or signed release bundle is needed for everyday testing.

Alternatively, put `FLUTTER_ROOT=/path/to/flutter-3.50.1` in the ignored root `.env.local`. The npm Flutter commands use that SDK without changing your global installation. Optional `ANDROID_HOME`, `ANDROID_SDK_ROOT` and `JAVA_HOME` entries select the Android SDK and JDK for this checkout too; these local entries override global environment values for the Flutter process only. The selected Android SDK's `platform-tools` and `emulator` directories take precedence on the child process's PATH, preventing an older ADB installation from interfering.

In Android Studio's **Device Manager**, create a tablet and a portrait phone, for example Pixel 8. The local development setup uses API 35 profiles named `Duckling_Tablet` and `Duckling_Phone`. Start either profile in Device Manager or with `npm run android:emulator -- Duckling_Tablet`.

From the repository root, keep the backend and browser frontend running:

```sh
npm run dev
```

Complete the owner setup at `http://localhost:5173` if needed. In a second terminal:

```sh
npm run dev:android
```

Choose the Android emulator if Flutter offers several devices. Alternatively, find its ID with `npm run android:devices` and run `npm run dev:android -- -d emulator-5554`, replacing the ID as needed. Flutter's `r` hot reload updates the running native app; `R` restarts it. Backend edits continue to reload through `npm run dev`.

The app's debug connection screen suggests **`http://10.0.2.2:5173`**. This points to your computer's localhost from the emulator. Connect, then sign in with your normal development staff account. Release builds accept HTTPS only; debug builds additionally allow HTTP on `10.0.2.2`, `localhost` and loopback IPs. Production café data is separate from the local development database.

To change an already configured address, choose **Account → Change server** or **Controls → Change server** in the native app. The current address is prefilled. The new server is checked before switching; a failed check or cancellation keeps the current connection and basket. A successful change to a different server signs out, clears that device's unsent basket and opens the new server's login. Resolve any checkout awaiting confirmation before switching. Choosing the same address preserves the session and basket. Browser POS uses the website's address instead.

CI compiles the debug app to catch Android build failures. It does not upload APKs or AABs to GitHub artifacts or Releases. Local app binaries and signing files are excluded from Git, Docker contexts and source archives.

### Slow emulators on Windows

Create a separate clean profile in Device Manager so you can compare it without deleting existing devices. Use an **x86_64** image on an Intel/AMD PC. Android 15 / API 35 is a useful baseline when an API 36 image is unstable; the app still targets API 36.

- Start with four CPU cores and 4 GB RAM for a tablet, or 3 GB for a phone. Run one emulator at a time.
- A 1280×800 tablet at 160 dpi keeps the tablet layout with fewer pixels to draw. A 720×1600 phone at 320 dpi exercises the portrait layout.
- Compare **Hardware** graphics with **Automatic**. Check the actual renderer: automatic selection can fall back to software. After a graphics change use **Cold Boot Now**, without loading an old snapshot.
- Check `where.exe adb` in Windows. The current SDK's `platform-tools` must precede legacy Android folders. Restart Android Studio and terminals after changing PATH. Do not mix ADB clients from different SDK installations.

The Android SDK's `emulator -accel-check` should report WHPX as installed and usable. Keep Windows' page file system-managed. Forced Vulkan/GLDirectMem overrides in the user-wide `.android/advancedFeatures.ini` can also interfere with driver selection. Keep a backup before changing these local settings. See [Android's acceleration guide](https://developer.android.com/studio/run/emulator-acceleration) and [troubleshooting guide](https://developer.android.com/studio/run/emulator-troubleshooting).

The local **Duckling_Tablet** and **Duckling_Phone** profiles use that API 35 baseline with hardware graphics. Older API 36 and ATD test profiles have been removed. These profiles are local development conveniences, not repository files. Start one with:

```sh
npm run android:emulator -- Duckling_Tablet
npm run dev:android
```

Google ATD images are an additional lightweight comparison, but do not represent the complete Android system UI or all system interactions. Use a normal emulator or a real device for system-level behavior. If Android still reports system ANRs before opening the app, inspect emulator logs and the graphics driver/Windows virtualization combination. Those system errors are independent of the POS server.

## Local release bundle

Keep the upload keystore and its password backed up privately. They are excluded from Git, Docker contexts and source archives. Never replace a key that has already been registered in Play Console.

If you do not already have an upload key, create one once:

```sh
keytool -genkeypair -v -keystore duckling-upload.p12 -storetype PKCS12 -alias upload -keyalg RSA -keysize 4096 -validity 10000
```

Create the ignored file `apps/operations/android/key.properties`:

```properties
storeFile=/absolute/path/to/duckling-upload.p12
storePassword=your-private-password
keyAlias=upload
keyPassword=your-private-password
```

On Windows, use forward slashes in `storeFile`. For a new Android release, build the AAB explicitly on your computer, from the repository root:

```sh
npm run build:android:bundle
```

The bundle is at `apps/operations/build/app/outputs/bundle/release/app-release.aab`. Release builds require the upload key and never fall back to a debug key. Each Play upload needs a higher build number after `+` in `pubspec.yaml`. Building or releasing the Docker app never triggers an AAB build or Play upload.

## Play Console

Create **Duckling POS** as an app, choose your languages and use Google Play App Signing. Upload the signed AAB to **Internal testing** first. The package ID is fixed by the bundle and cannot be changed after publishing.

Before a production submission, complete the store listing, screenshots, privacy policy, Data safety, content rating and reviewer access instructions. Describe the data your configured café server actually handles; this app sends staff credentials and orders to that server. No advertising or analytics service is bundled. Play Console will show any account-specific testing requirements.

Upload that local AAB manually to Play Console. Screenshots, listing changes and Play release notes are maintained there; none are attached to a GitHub Release. Google Play's Developer Publishing API can automate these operations later with separately configured credentials and an explicit publishing command. No Play credentials, automatic uploads, rollout changes or screenshot replacements are configured in this repository.
