import 'dart:io';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:web_socket_channel/io.dart';
import 'package:web_socket_channel/web_socket_channel.dart';

http.Client platformClient(Uri base) => NativeSessionClient(base);
Future<void> forgetSession(http.Client client) async {
  if (client is NativeSessionClient) await client.forgetSession();
}

WebSocketChannel platformSocket(Uri uri, http.Client client) =>
    IOWebSocketChannel.connect(
      uri,
      headers: client is NativeSessionClient ? client.sessionHeaders : null,
    );

/// A session is encrypted at rest and scoped to one server origin. Never follow
/// an HTTP redirect with credentials, including redirects to another host.
class NativeSessionClient extends http.BaseClient {
  final Uri origin;
  final http.Client transport;
  final FlutterSecureStorage storage;
  late final String _key = 'session:${origin.origin}';
  String? _cookie;
  Future<void>? _restore;
  NativeSessionClient(
    this.origin, {
    http.Client? transport,
    FlutterSecureStorage? storage,
  }) : transport = transport ?? http.Client(),
       storage = storage ?? const FlutterSecureStorage();

  Map<String, String> get sessionHeaders => {
    if (_cookie != null) 'Cookie': 'duckling_session=$_cookie',
  };
  Future<void> forgetSession() async {
    await (_restore ?? Future<void>.value());
    _restore = Future<void>.value();
    _cookie = null;
    await storage.delete(key: _key);
  }

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    if (request.url.origin != origin.origin) {
      throw StateError('The request must use the selected server.');
    }
    await (_restore ??= storage.read(key: _key).then((value) {
      _cookie = value;
    }));
    request.followRedirects = false;
    request.headers.addAll(sessionHeaders);
    final response = await transport.send(request);
    final rawCookie = response.headers['set-cookie'];
    if (rawCookie != null) {
      final cookie = Cookie.fromSetCookieValue(rawCookie);
      if (cookie.name == 'duckling_session') {
        _cookie = cookie.value.isEmpty || cookie.maxAge == 0
            ? null
            : cookie.value;
        if (_cookie == null) {
          await storage.delete(key: _key);
        } else {
          await storage.write(key: _key, value: _cookie);
        }
      }
    }
    if (response.statusCode == 401) {
      _cookie = null;
      await storage.delete(key: _key);
    }
    return response;
  }

  @override
  void close() => transport.close();
}
