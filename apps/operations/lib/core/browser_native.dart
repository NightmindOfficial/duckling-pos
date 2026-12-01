void openReceipt(String id) {}
void setBrandIcon(String path) {}
Stream<void> networkChanges() => const Stream.empty();
void openTracking(String id) {}
void openAdmin() {}
void openSource() {}
void setRoute(String route) {}
void fullscreen() {}
bool isFullscreen() => false;
Stream<bool> fullscreenChanges() => const Stream.empty();
Future<void> prepareSound({bool test = true}) async {}
void installSoundUnlock({void Function()? onReady}) {}
void setSoundEnabled(bool enabled) {}
bool soundIsReady() => false;
void playChime([String action = 'created']) {}
