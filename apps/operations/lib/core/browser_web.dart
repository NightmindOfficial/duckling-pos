import 'package:web/web.dart' as web;

import 'dart:js_interop';
import 'dart:async';

void finishStartup() =>
    web.window.dispatchEvent(web.Event('duckling-app-ready'));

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
web.HTMLAudioElement? _mediaAudio;
bool _mediaReady = false;
int _mediaGeneration = 0;
void Function()? _soundChanged;
bool get _appleTouchAudio =>
    RegExp(r'iPad|iPhone|iPod').hasMatch(web.window.navigator.userAgent) ||
    (web.window.navigator.userAgent.contains('Macintosh') &&
        web.window.navigator.maxTouchPoints > 1);

@JS('navigator.audioSession')
external _AudioSession? get _audioSession;

extension type _AudioSession(JSObject _) implements JSObject {
  external set type(String value);
}

String _toneAsset(String action) =>
    Uri.parse(web.document.baseURI)
        .resolve('assets/assets/sounds/$action.wav')
        .toString();

Future<void> _prepareMediaAudio() async {
  final media = _mediaAudio ??= web.HTMLAudioElement()..preload = 'auto';
  final generation = ++_mediaGeneration;
  try {
    _audioSession?.type = 'transient';
  } catch (_) {
    /* Optional on older WebKit. */
  }
  media.setAttribute('playsinline', '');
  final silence = _toneAsset('silence');
  if (media.src != silence) media.src = silence;
  // Call play synchronously in the touch/click handler, before awaiting anything.
  await media.play().toDart.timeout(const Duration(seconds: 3));
  if (generation != _mediaGeneration) return;
  media.pause();
  _mediaReady = true;
}

Future<void> openExternalOrder(Uri url) async {
  web.window.open(url.toString(), '_blank', 'noopener');
}

void setBrandIcon(String path) {
  final icon =
      (web.document.querySelector('link[rel="icon"]')
          as web.HTMLLinkElement?) ??
      web.HTMLLinkElement();
  icon.rel = 'icon';
  icon.removeAttribute('type');
  final href = path.isEmpty ? '/branding/logo.svg' : path;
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
void openPosAppearance() => web.window.open(
  '/admin?tab=Settings&section=Appearance&appearance=pos',
  '_blank',
  'noopener',
);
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
bool? _soundReadyAtGestureStart;
bool nextSoundEnabled(bool enabled) {
  final ready = _soundReadyAtGestureStart ?? soundIsReady();
  _soundReadyAtGestureStart = null;
  return !enabled || !ready;
}

void setSoundEnabled(bool enabled) {
  _soundEnabled = enabled;
  if (!enabled) {
    _mediaGeneration++;
    _mediaAudio?.pause();
    _mediaReady = false;
  }
}

void installSoundUnlock({void Function()? onReady}) {
  _soundChanged = onReady;
  void unlock(web.Event event) {
    if (_soundEnabled && !soundIsReady()) {
      prepareSound(test: false)
          .then((_) => onReady?.call())
          .catchError((Object _) {});
    }
  }

  final options = web.AddEventListenerOptions(capture: true, passive: true);
  final beginGesture = ((web.Event event) {
    // Semantics clicks can arrive after audio has unlocked and Flutter rebuilt.
    // Remember the state before this gesture started the asynchronous unlock.
    if (event.type != 'keydown' || !(event as web.KeyboardEvent).repeat) {
      _soundReadyAtGestureStart = soundIsReady();
    }
    unlock(event);
  }).toJS;
  for (final event in ['pointerdown', 'keydown']) {
    web.window.addEventListener(event, beginGesture, options);
  }
  final listener = unlock.toJS;
  for (final event in ['touchend', 'click']) {
    web.window.addEventListener(event, listener, options);
  }
  web.document.addEventListener(
    'visibilitychange',
    ((web.Event _) {
      if (web.document.visibilityState == 'visible' && _soundEnabled) {
        if (_appleTouchAudio) _mediaReady = false;
        prepareSound(test: false)
            .then((_) => onReady?.call())
            .catchError((Object _) {
              onReady?.call();
            });
      }
    }).toJS,
  );
  if (_soundEnabled) {
    prepareSound(test: false)
        .then((_) => onReady?.call())
        .catchError((Object _) {});
  }
}

Future<void> prepareSound({bool test = true}) async {
  if (_appleTouchAudio) {
    if (!_mediaReady) await _prepareMediaAudio();
  } else {
    if (_audio == null || _audio!.state == 'closed') {
      _audio = web.AudioContext();
      _audio!.addEventListener(
        'statechange',
        ((web.Event _) => _soundChanged?.call()).toJS,
      );
    }
    await _audio!.resume().toDart.timeout(const Duration(seconds: 3));
    if (_audio!.state != 'running') {
      throw StateError('Audio is blocked. Check the browser sound permission.');
    }
  }
  if (test) playChime();
}

bool soundIsReady() =>
    _appleTouchAudio ? _mediaReady : _audio?.state == 'running';
void playChime([String action = 'created']) {
  if (action == 'ready' || action == 'completed') return;
  if (_appleTouchAudio) {
    if (!_soundEnabled || !_mediaReady) return;
    const actions = {
      'cancelled',
      'rejected',
      'edited',
      'accepted',
      'preparing',
      'acceptance-expiring',
      'acceptance-urgent',
      'expiring',
      'overdue',
    };
    final media = _mediaAudio!, generation = ++_mediaGeneration;
    media.src = _toneAsset(actions.contains(action) ? action : 'created');
    unawaited(
      media.play().toDart.catchError((Object _) {
        if (generation == _mediaGeneration) {
          _mediaReady = false;
          _soundChanged?.call();
        }
        return null;
      }),
    );
    return;
  }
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
