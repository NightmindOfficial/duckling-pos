import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:audioplayers/audioplayers.dart';

import 'backend.dart';
import 'app_brand.dart';

void finishStartup() => markNativeStartupReady();

Future<void> openExternalOrder(Uri url) async {
  if (url.path == '/receipt' &&
      defaultTargetPlatform == TargetPlatform.android) {
    await const MethodChannel('dev.nightmind.ducklingpos/receipt')
        .invokeMethod<void>('open', {'url': url.toString()});
    return;
  }
  if (!await launchUrl(
    url,
    mode: url.path == '/receipt'
        ? LaunchMode.inAppWebView
        : LaunchMode.externalApplication,
    webViewConfiguration: const WebViewConfiguration(),
  )) {
    throw StateError('The link could not be opened.');
  }
}

void _open(String path) => unawaited(
  launchUrl(backendOrigin.resolve(path), mode: LaunchMode.externalApplication),
);
void openReceipt(String id) => _open('/receipt?id=${Uri.encodeComponent(id)}');
void setBrandIcon(String path) {}
Stream<void> networkChanges() {
  late StreamController<void> controller;
  AppLifecycleListener? listener;
  controller = StreamController<void>(
    onListen: () {
      listener = AppLifecycleListener(onResume: () => controller.add(null));
    },
    onCancel: () => listener?.dispose(),
  );
  return controller.stream;
}

void openTracking(String id) =>
    _open('/track?order=${Uri.encodeComponent(id)}');
void openAdmin() => _open('/admin');
void openPosAppearance() =>
    _open('/admin?tab=Settings&section=Appearance&appearance=pos');
void setRoute(String route) {}
bool _immersive = false, _enabled = true;
final _fullscreen = StreamController<bool>.broadcast();
void fullscreen() {
  _immersive = !_immersive;
  unawaited(
    SystemChrome.setEnabledSystemUIMode(
      _immersive ? SystemUiMode.immersiveSticky : SystemUiMode.edgeToEdge,
    ),
  );
  _fullscreen.add(_immersive);
}

bool isFullscreen() => _immersive;
Stream<bool> fullscreenChanges() => _fullscreen.stream;
Future<void> prepareSound({bool test = true}) async {
  if (test) playChime();
}

void installSoundUnlock({void Function()? onReady}) {
  onReady?.call();
}

void setSoundEnabled(bool enabled) {
  _enabled = enabled;
}

bool soundIsReady() => true;
bool nextSoundEnabled(bool enabled) => !enabled;
final _player = AudioPlayer();
void playChime([String action = 'created']) {
  if (!_enabled || action == 'ready' || action == 'completed') return;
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
  final name = actions.contains(action) ? action : 'created';
  unawaited(
    _player.play(AssetSource('sounds/$name.wav')).catchError((Object _) {}),
  );
}
