import 'package:flutter_test/flutter_test.dart';

import 'dart:io';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:duckling_operations/core/backend.dart';
import 'package:duckling_operations/core/client_native.dart';
import 'package:duckling_operations/core/api.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));
  test(
    'forgetting a native session removes only the selected server credentials',
    () async {
      FlutterSecureStorage.setMockInitialValues({
        'session:https://old.example': 'old-token',
        'session:https://other.example': 'other-token',
      });
      final cookies = <String?>[];
      final client = NativeSessionClient(
        Uri.parse('https://old.example'),
        transport: MockClient((request) async {
          cookies.add(request.headers['Cookie']);
          return http.Response('{}', 200);
        }),
      );
      await client.get(Uri.parse('https://old.example/api/v1/session'));
      await client.forgetSession();
      await client.get(Uri.parse('https://old.example/api/v1/session'));
      expect(cookies, ['duckling_session=old-token', null]);
      const storage = FlutterSecureStorage();
      expect(await storage.read(key: 'session:https://old.example'), isNull);
      expect(
        await storage.read(key: 'session:https://other.example'),
        'other-token',
      );
      client.close();
    },
  );
  test(
    'authenticates native live updates with the restored server-scoped session',
    () async {
      final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
      final origin = Uri.parse('http://127.0.0.1:${server.port}');
      FlutterSecureStorage.setMockInitialValues({
        'session:${origin.origin}': 'native-session',
      });
      final client = NativeSessionClient(
        origin,
        transport: MockClient((_) async => http.Response('{}', 200)),
      );
      try {
        await client.get(origin.resolve('/api/v1/bootstrap'));
        final incoming = server.first;
        final channel = platformSocket(
          origin.replace(scheme: 'ws', path: '/api/v1/events'),
          client,
        );
        final request = await incoming.timeout(const Duration(seconds: 5));
        expect(
          request.headers.value('cookie'),
          'duckling_session=native-session',
        );
        final socket = await WebSocketTransformer.upgrade(request);
        await channel.ready;
        socket.add('{"type":"connected"}');
        expect(await channel.stream.first, '{"type":"connected"}');
        await channel.sink.close();
        await socket.close();
      } finally {
        client.close();
        await server.close(force: true);
      }
    },
  );
  test(
    'external receipt and tracking links use an order token in the fragment',
    () async {
      final api = DucklingApi(
        base: Uri.parse('https://cafe.example/api/v1/'),
        client: MockClient((request) async {
          expect(request.url.path, '/api/v1/orders/order-1/tracking');
          return http.Response('{"token":"order-scoped-token"}', 200);
        }),
      );
      expect(
        (await api.orderLink('order-1')).toString(),
        'https://cafe.example/track#order-scoped-token',
      );
      expect(
        (await api.orderLink('order-1', receipt: true)).toString(),
        'https://cafe.example/receipt#order-scoped-token',
      );
      api.close();
    },
  );

  test('accepts only HTTPS origins without embedded credentials or paths', () {
    expect(
      serverOrigin(
        ' https://pos.example.com:8443/ ',
        allowDevelopmentHttp: false,
      ).toString(),
      'https://pos.example.com:8443/',
    );
    for (final value in [
      'http://example.com',
      'https://user:secret@example.com',
      'https://example.com/admin',
      'https://example.com/?token=secret',
      'https://example.com/#secret',
      'file:///server',
    ]) {
      expect(
        () => serverOrigin(value, allowDevelopmentHttp: false),
        throwsFormatException,
      );
    }
  });
  test('debug builds allow only local emulator HTTP origins', () {
    for (final host in ['10.0.2.2', 'localhost', '127.0.0.1', '[::1]']) {
      expect(
        serverOrigin('http://$host:5173', allowDevelopmentHttp: true).scheme,
        'http',
      );
    }
    for (final value in [
      'http://example.com',
      'http://10.0.2.20:5173',
      'http://10.0.2.2.evil.example',
      'http://user:password@10.0.2.2',
      'http://10.0.2.2/admin',
    ]) {
      expect(
        () => serverOrigin(value, allowDevelopmentHttp: true),
        throwsFormatException,
      );
    }
  });

  test('persists login cookies encrypted, restores only on the same origin and clears on logout', () async {
    final origin = Uri.parse('https://cafe.example/api/v1/');
    final client = NativeSessionClient(
      origin,
      transport: MockClient((request) async {
        expect(request.followRedirects, isFalse);
        if (request.url.path.endsWith('/login')) {
          return http.Response(
            '{}',
            200,
            headers: {
              'set-cookie':
                  'duckling_session=private-session; Path=/; Secure; HttpOnly',
            },
          );
        }
        expect(request.headers['Cookie'], 'duckling_session=private-session');
        return http.Response('{}', 200);
      }),
    );
    await client.post(origin.resolve('login'));
    await client.get(origin.resolve('catalog'));
    expect(client.sessionHeaders['Cookie'], 'duckling_session=private-session');
    final restored = NativeSessionClient(
      origin,
      transport: MockClient((request) async {
        expect(request.headers['Cookie'], 'duckling_session=private-session');
        return http.Response(
          '{}',
          200,
          headers: {'set-cookie': 'duckling_session=; Max-Age=0; Path=/'},
        );
      }),
    );
    await restored.post(origin.resolve('logout'));
    expect(restored.sessionHeaders, isEmpty);
    final isolated = NativeSessionClient(
      Uri.parse('https://other.example'),
      transport: MockClient((request) async {
        expect(request.headers['Cookie'], isNull);
        return http.Response('{}', 200);
      }),
    );
    await isolated.get(Uri.parse('https://other.example/api/v1/catalog'));
    await expectLater(
      client.get(Uri.parse('https://other.example/catalog')),
      throwsStateError,
    );
    client.close();
    restored.close();
    isolated.close();
  });

  test('removes expired credentials after authentication failure', () async {
    FlutterSecureStorage.setMockInitialValues({
      'session:https://cafe.example': 'expired',
    });
    final client = NativeSessionClient(
      Uri.parse('https://cafe.example'),
      transport: MockClient((_) async => http.Response('{}', 401)),
    );
    await client.get(Uri.parse('https://cafe.example/api/v1/session'));
    expect(client.sessionHeaders, isEmpty);
    expect(
      await const FlutterSecureStorage().read(
        key: 'session:https://cafe.example',
      ),
      isNull,
    );
    client.close();
  });
}
