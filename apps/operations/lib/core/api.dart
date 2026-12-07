import 'dart:convert';

import 'package:http/http.dart' as http;

import 'client.dart';
import 'models.dart';
import 'backend.dart';

import 'package:web_socket_channel/web_socket_channel.dart';

class ApiException implements Exception {
  final int status;
  final String code;
  final String message;
  const ApiException(this.status, this.code, this.message);
  @override
  String toString() => message;
}

class DucklingApi {
  int _responseSequence = 0;
  DateTime? lastResponse;
  void Function(bool connected)? onConnectionChanged;
  final Uri base;
  final http.Client _client;
  DucklingApi({Uri? base, http.Client? client})
    : base = base ?? backendOrigin.resolve('/api/v1/'),
      _client =
          client ?? platformClient(base ?? backendOrigin.resolve('/api/v1/'));

  WebSocketChannel connectEvents(Uri uri) => platformSocket(uri, _client);

  Future<dynamic> request(
    String path, {
    String method = 'GET',
    Object? body,
    Map<String, String> headers = const {},
  }) async {
    final sequence = _responseSequence;
    final request = http.Request(method, base.resolve(path));
    request.headers.addAll({
      if (body != null) 'Content-Type': 'application/json',
      'x-duckling-request': '1',
      ...headers,
    });
    if (body != null) request.body = jsonEncode(body);
    late http.Response response;
    try {
      response = await _client
          .send(request)
          .then(http.Response.fromStream)
          .timeout(const Duration(seconds: 10));
    } catch (_) {
      if (sequence == _responseSequence) onConnectionChanged?.call(false);
      rethrow;
    }
    dynamic data;
    try {
      data = jsonDecode(response.body);
    } catch (_) {
      if (sequence == _responseSequence) onConnectionChanged?.call(false);
      rethrow;
    }
    if (response.statusCode < 500) {
      _responseSequence++;
      lastResponse = DateTime.now();
      onConnectionChanged?.call(true);
    } else if (sequence == _responseSequence) {
      onConnectionChanged?.call(false);
    }
    if (response.statusCode >= 400) {
      throw ApiException(
        response.statusCode,
        data['code'] ?? 'REQUEST_FAILED',
        data['error'] ?? 'Request failed',
      );
    }
    return data;
  }

  Future<Session> session() async => Session.fromJson(await request('session'));
  Future<void> forgetLocalSession() => forgetSession(_client);
  Future<String> legalDocument(String document) async {
    final filename = document == 'notice' ? 'notice' : 'license';
    final response = await _client
        .get(base.resolve('../../$filename.txt'))
        .timeout(const Duration(seconds: 10));
    if (response.statusCode != 200 ||
        !((response.headers['content-type'] ?? '').contains('text/plain'))) {
      throw StateError('The license could not be loaded.');
    }
    return response.body;
  }

  Future<OperationsBootstrap> bootstrap() async =>
      OperationsBootstrap.fromJson(await request('bootstrap?operations=true'));
  Future<SettingsDto> settings() async =>
      SettingsDto.fromJson((await request('info'))['settings']);
  Future<void> loginPin(String pin) async =>
      request('login/pin', method: 'POST', body: {'pin': pin});
  Future<void> availability(Product product, bool available) async => request(
    'products/${product.id}/availability',
    method: 'POST',
    body: {'version': product.version, 'available': available},
  );
  Future<void> categoryAvailability(Category category, bool available) async =>
      request(
        'categories/${category.id}/availability',
        method: 'POST',
        body: {'available': available, 'expected': category.available != false},
      );
  Future<void> optionAvailability(
    Product product,
    String optionId,
    bool available,
  ) async => request(
    'products/${product.id}/options/$optionId/availability',
    method: 'POST',
    body: {'version': product.version, 'available': available},
  );
  Future<Catalog> catalog() async => Catalog.fromJson(await request('catalog'));
  Future<List<Order>> orders() async =>
      (await request('orders?recent=true') as List)
          .map((o) => Order.fromJson(o))
          .toList();
  Future<void> health() async => request('health');
  Future<String> createPairing() async =>
      (await request('admin/displays', method: 'POST'))['url'] as String;
  Future<List<DisplayOrder>> display() async =>
      (await request('display') as List)
          .map((o) => DisplayOrder.fromJson(o))
          .toList();
  Future<void> transition(
    Order order,
    String status, {
    String? reason,
    String? reasonCode,
  }) async => request(
    'orders/${order.id}/status',
    method: 'POST',
    body: {
      'status': status,
      'version': order.version,
      'reason': ?reason,
      'reasonCode': ?reasonCode,
    },
  );
  Future<void> decideAddition(
    Order order,
    String additionId,
    bool accept,
  ) async => request(
    'orders/${order.id}/additions/$additionId',
    method: 'POST',
    body: {
      'version': order.version,
      'decision': accept ? 'accepted' : 'rejected',
    },
  );
  Future<Map<String, dynamic>> checkout(
    Map<String, dynamic> body,
    String key,
  ) async => Map<String, dynamic>.from(
    await request(
      'orders',
      method: 'POST',
      body: body,
      headers: {'Idempotency-Key': key},
    ),
  );
  Future<void> login(String username, String password) async => request(
    'login',
    method: 'POST',
    body: {'username': username, 'password': password},
  );
  Future<void> logout() async => request('logout', method: 'POST');
  Future<Uri> orderLink(String id, {bool receipt = false}) async {
    final response = await request(
      'orders/${Uri.encodeComponent(id)}/tracking',
    );
    return base
        .resolve('../../${receipt ? 'receipt' : 'track'}')
        .replace(fragment: response['token'] as String);
  }

  Future<void> pair(String code) async =>
      request('displays/redeem', method: 'POST', body: {'code': code});
  void close() => _client.close();
}

class OperationsBootstrap {
  final SettingsDto settings;
  final OrderingDto ordering;
  final Session? session;
  final Catalog? catalog;
  final List<Order> orders;
  final List<DisplayOrder> display;
  final int revision;
  OperationsBootstrap.fromJson(Map<String, dynamic> json)
    : settings = SettingsDto.fromJson(json['info']['settings']),
      ordering = OrderingDto.fromJson(json['info']['ordering']),
      session = json['session'] == null || json['session']['kind'] == 'guest'
          ? null
          : Session.fromJson(json['session']),
      catalog = json['catalog'] == null
          ? null
          : Catalog.fromJson(json['catalog']),
      orders = ((json['orders'] ?? []) as List)
          .map((value) => Order.fromJson(value))
          .toList(),
      display = ((json['display'] ?? []) as List)
          .map((value) => DisplayOrder.fromJson(value))
          .toList(),
      revision = json['revision'];
}
