import 'package:web/web.dart' as web;
import 'dart:js_interop';
import 'dart:async';

Stream<void> networkChanges() {
  late StreamController<void> controller;
  final listener = ((web.Event _) => controller.add(null)).toJS;
  controller = StreamController<void>(
    onListen: () {
      web.window.addEventListener('online', listener);
      web.window.addEventListener('offline', listener);
    },
    onCancel: () {
      web.window.removeEventListener('online', listener);
      web.window.removeEventListener('offline', listener);
    },
  );
  return controller.stream;
}

web.AudioContext? _audio;
void setBrandIcon(String path) {
  final icon =
      (web.document.querySelector('link[rel="icon"]')
          as web.HTMLLinkElement?) ??
      web.HTMLLinkElement();
  icon.rel = 'icon';
  icon.removeAttribute('type');
  final href = path.isEmpty ? '/icon.svg' : path;
  if (icon.getAttribute('href') != href) icon.href = href;
  if (icon.parentNode == null) web.document.head?.append(icon);
}

void openReceipt(String id) => web.window.open(
  '/receipt?id=${Uri.encodeComponent(id)}',
  '_blank',
  'noopener',
);
void openTracking(String id) => web.window.open(
  '/track?order=${Uri.encodeComponent(id)}',
  '_blank',
  'noopener',
);
void openAdmin() => web.window.open('/admin', '_blank', 'noopener');
void setRoute(String route) =>
    web.window.history.replaceState(null, '', '#/$route');
void fullscreen() {
  if (isFullscreen()) {
    web.document.exitFullscreen();
  } else {
    web.document.documentElement?.requestFullscreen();
  }
}

bool isFullscreen() => web.document.fullscreenElement != null;
Stream<bool> fullscreenChanges() {
  late StreamController<bool> controller;
  final listener = ((web.Event _) => controller.add(isFullscreen())).toJS;
  controller = StreamController<bool>(
    onListen: () => web.document.addEventListener('fullscreenchange', listener),
    onCancel: () =>
        web.document.removeEventListener('fullscreenchange', listener),
  );
  return controller.stream;
}

bool _soundEnabled = true;
void setSoundEnabled(bool enabled) {
  _soundEnabled = enabled;
}

void installSoundUnlock({void Function()? onReady}) {
  void unlock(web.Event event) {
    if (_soundEnabled && !soundIsReady()) {
      prepareSound(
        test: false,
      ).then((_) => onReady?.call()).catchError((Object _) {});
    }
  }

  web.window.addEventListener('click', unlock.toJS);
  web.window.addEventListener('keydown', unlock.toJS);
  if (_soundEnabled) {
    prepareSound(
      test: false,
    ).then((_) => onReady?.call()).catchError((Object _) {});
  }
}

Future<void> prepareSound({bool test = true}) async {
  _audio ??= web.AudioContext();
  await _audio!.resume().toDart;
  if (_audio!.state != 'running') {
    throw StateError('Audio is blocked. Check the browser sound permission.');
  }
  if (test) playChime();
}

bool soundIsReady() => _audio?.state == 'running';
void playChime([String action = 'created']) {
  if (action == 'ready' || action == 'completed') return;
  final audio = _audio;
  if (!_soundEnabled || audio == null || audio.state != 'running') return;
  final notes = switch (action) {
    'cancelled' => [523.25, 392.0, 261.63],
    'rejected' => [349.23, 261.63, 174.61],
    'edited' => [783.99, 659.25, 783.99],
    'accepted' => [523.25, 659.25],
    'preparing' => [440.0, 587.33],
    'acceptance-expiring' => [659.25, 880.0, 659.25],
    'acceptance-urgent' => [987.77, 987.77, 1318.51],
    'expiring' => [587.33, 783.99],
    'overdue' => [880.0, 440.0, 880.0, 440.0],
    _ => [659.25, 830.61, 987.77],
  };
  for (var i = 0; i < notes.length; i++) {
    final oscillator = audio.createOscillator(), gain = audio.createGain();
    final start = audio.currentTime + i * .24;
    oscillator.frequency.value = notes[i];
    oscillator.type = 'sine';
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(.25, start + .015);
    gain.gain.exponentialRampToValueAtTime(.001, start + .30);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + .32);
  }
}
