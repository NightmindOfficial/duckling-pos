import 'dart:async';
import 'dart:convert';
import 'package:web_socket_channel/web_socket_channel.dart';
import 'api.dart';
import 'models.dart';
import 'connection_monitor.dart';
import 'browser.dart';

class OperationsSnapshot {
  final Session? session;
  final Catalog? catalog;
  final SettingsDto? settings;
  final List<Order> orders;
  final List<Order> recentOrders;
  final List<DisplayOrder> display;
  final bool connected;
  final bool unreachable;
  final String? error;
  const OperationsSnapshot({
    this.session,
    this.catalog,
    this.settings,
    this.orders = const [],
    this.recentOrders = const [],
    this.display = const [],
    this.connected = false,
    this.unreachable = false,
    this.error,
  });
}

class OperationsRepository {
  final DucklingApi api;
  final _controller = StreamController<OperationsSnapshot>.broadcast();
  OperationsSnapshot current = const OperationsSnapshot();
  WebSocketChannel? _socket;
  Timer? _poll, _retry, _heartbeat;
  bool _socketReady = false, _probing = false;
  bool _started = false;
  bool _closed = false, _loading = false, _dirty = false;
  bool _fullRefreshRequested = true;
  Completer<void>? _refreshDone;
  int _delay = 1;
  int? _revision;
  bool _everConnected = false;
  late final ConnectionMonitor _monitor;
  StreamSubscription<void>? _networkHints;
  Stream<OperationsSnapshot> get snapshots => _controller.stream;
  OperationsRepository(this.api) {
    _monitor = ConnectionMonitor(
      changed: (lost) => _publishConnection(!lost),
      check: () => unawaited(_checkHealth()),
      recovered: () => unawaited(refresh()),
    );
    api.onConnectionChanged = (online) {
      if (_closed) return;
      if (online) {
        if (_started) _scheduleHeartbeat();
        _monitor.success();
      } else {
        _monitor.failure();
      }
    };
  }

  void _publishConnection(bool online) {
    if (_closed || current.unreachable == !online) return;
    current = OperationsSnapshot(
      session: current.session,
      catalog: current.catalog,
      settings: current.settings,
      orders: current.orders,
      recentOrders: current.recentOrders,
      display: current.display,
      connected: current.connected,
      unreachable: !online,
      error: current.error,
    );
    _controller.add(current);
    if (online) unawaited(refresh());
  }

  Future<void> _checkHealth() async {
    if (_probing || _closed) return;
    _probing = true;
    try {
      await api.health();
    } catch (_) {
    } finally {
      _probing = false;
    }
  }

  Future<void> start() async {
    _started = true;
    _networkHints ??= networkChanges().listen((_) {
      unawaited(_checkHealth());
    });
    await refresh();
    if (current.session != null && _socket == null) _connect();
    _poll ??= Timer.periodic(const Duration(seconds: 30), (_) => refresh());
    _scheduleHeartbeat();
  }

  void _scheduleHeartbeat() {
    _heartbeat?.cancel();
    _heartbeat = Timer(const Duration(seconds: 10), () {
      if (_closed) return;
      unawaited(_checkHealth());
      _scheduleHeartbeat();
    });
  }

  Future<void> refresh({bool ordersOnly = false}) async {
    if (_closed) return;
    if (!ordersOnly) _fullRefreshRequested = true;
    if (_loading) {
      _dirty = true;
      await _refreshDone!.future;
      return;
    }
    _loading = true;
    final completion = Completer<void>();
    _refreshDone = completion;
    final full =
        _fullRefreshRequested ||
        current.session == null ||
        current.settings == null ||
        (current.session?.kind == 'staff' && current.catalog == null);
    _fullRefreshRequested = false;
    SettingsDto? settings = current.settings;
    try {
      if (full) {
        final initial = await api.bootstrap();
        _revision = initial.revision;
        settings = initial.settings;
        current = OperationsSnapshot(
          session: initial.session,
          settings: settings,
          catalog: initial.catalog,
          orders: List.unmodifiable(
            initial.orders.where(
              (order) => ![
                'completed',
                'cancelled',
                'rejected',
              ].contains(order.status),
            ),
          ),
          recentOrders: List.unmodifiable(initial.orders),
          display: List.unmodifiable(initial.display),
          connected: _socketReady,
        );
      } else {
        final session = current.session!;
        if (session.kind == 'display') {
          current = OperationsSnapshot(
            session: session,
            settings: settings,
            display: List.unmodifiable(await api.display()),
            connected: _socketReady,
          );
        } else {
          final result = await Future.wait([
            Future<Catalog>.value(current.catalog!),
            api.orders(),
            api.display(),
          ]);
          current = OperationsSnapshot(
            session: session,
            catalog: result[0] as Catalog,
            settings: settings,
            orders: List.unmodifiable(
              (result[1] as List<Order>).where(
                (o) =>
                    !['completed', 'cancelled', 'rejected'].contains(o.status),
              ),
            ),
            recentOrders: List.unmodifiable(result[1] as List<Order>),
            display: List.unmodifiable(result[2] as List<DisplayOrder>),
            connected: _socketReady,
          );
        }
      }
    } catch (error) {
      final expired =
          error is ApiException && (error.status == 401 || error.status == 403);
      current = OperationsSnapshot(
        session: expired ? null : current.session,
        catalog: current.catalog,
        settings: settings,
        orders: current.orders,
        recentOrders: current.recentOrders,
        display: current.display,
        error: error.toString(),
        unreachable: current.unreachable,
      );
    } finally {
      _loading = false;
      if (!_closed) _controller.add(current);
      if (_started &&
          !_closed &&
          current.session != null &&
          _socket == null &&
          _retry == null) {
        _connect();
      }
      if (_dirty) {
        _dirty = false;
        await refresh(ordersOnly: true);
      }
      completion.complete();
    }
  }

  void _connect() {
    _retry = null;
    if (_closed || current.session == null || _socket != null) return;
    final uri = api.base
        .resolve('events')
        .replace(scheme: api.base.scheme == 'https' ? 'wss' : 'ws');
    final channel = WebSocketChannel.connect(uri);
    _socket = channel;
    channel.ready
        .then((_) {
          _socketReady = true;
          _delay = 1;
        })
        .catchError((Object error) {
          _disconnected(channel);
        });
    channel.stream.listen(
      (message) {
        try {
          final event = jsonDecode(message as String);
          if (event['type'] == 'connected') {
            if (_everConnected || event['revision'] != _revision) {
              unawaited(refresh());
            }
            _everConnected = true;
          } else if (event['type'] == 'changed') {
            unawaited(refresh(ordersOnly: event['resource'] == 'orders'));
          }
        } catch (_) {
          refresh();
        }
      },
      onError: (Object error) => _disconnected(channel),
      onDone: () => _disconnected(channel),
    );
  }

  void _disconnected(WebSocketChannel channel) {
    if (_closed || _socket != channel) return;
    _socket = null;
    _socketReady = false;
    current = OperationsSnapshot(
      session: current.session,
      catalog: current.catalog,
      settings: current.settings,
      orders: current.orders,
      recentOrders: current.recentOrders,
      display: current.display,
      connected: false,
      unreachable: current.unreachable,
      error: current.error,
    );
    _controller.add(current);
    unawaited(_checkHealth());
    _retry?.cancel();
    _retry = Timer(Duration(seconds: _delay), _connect);
    _delay = (_delay * 2).clamp(1, 15);
  }

  Future<void> login(String username, String password) async {
    await api.login(username, password);
    await start();
  }

  Future<void> loginPin(String pin) async {
    await api.loginPin(pin);
    await start();
  }

  Future<void> availability(Product product, bool available) async {
    await api.availability(product, available);
    await refresh();
  }

  Future<void> pair(String code) async {
    await api.pair(code);
    await start();
  }

  Future<void> transition(Order order, String status) async {
    await api.transition(order, status);
    await refresh(ordersOnly: true);
  }

  Future<void> close() async {
    _closed = true;
    _poll?.cancel();
    _heartbeat?.cancel();
    _monitor.close();
    await _networkHints?.cancel();
    _retry?.cancel();
    await _socket?.sink.close();
    await _controller.close();
    api.close();
  }
}
