import 'dart:async';

/// A transient timeout must not cover a usable screen. Confirm loss through health probes.
class ConnectionMonitor {
  static const retryInterval = Duration(seconds: 10);
  final void Function(bool) changed;
  final void Function() check;
  final void Function()? recovered;
  final Duration reconnectGrace, startupGrace;
  bool unreachable = false, _succeeded = false, _elapsed = false;
  int _failures = 0;
  Timer? _grace, _retry;
  ConnectionMonitor({
    required this.changed,
    required this.check,
    this.recovered,
    this.reconnectGrace = const Duration(seconds: 3),
    this.startupGrace = const Duration(seconds: 8),
  });
  void success() {
    final retryData = _failures > 0;
    _succeeded = true;
    _failures = 0;
    _elapsed = false;
    _grace?.cancel();
    _grace = null;
    _retry?.cancel();
    _retry = null;
    if (unreachable) {
      unreachable = false;
      changed(false);
    } else if (retryData) {
      recovered?.call();
    }
  }

  void failure() {
    _failures++;
    if (_failures == 1) {
      _grace = Timer(_succeeded ? reconnectGrace : startupGrace, () {
        _elapsed = true;
        _publish();
      });
      _retry = Timer.periodic(retryInterval, (_) => check());
    }
    _publish();
  }

  void _publish() {
    if (_elapsed && _failures >= 2 && !unreachable) {
      unreachable = true;
      changed(true);
    }
  }

  void close() {
    _grace?.cancel();
    _retry?.cancel();
  }
}
