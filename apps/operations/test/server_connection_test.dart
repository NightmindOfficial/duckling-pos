import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:duckling_operations/core/api.dart';
import 'package:duckling_operations/core/server_connection.dart';
import 'package:duckling_operations/core/repository.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  testWidgets(
    'changing the address offers a prefilled editor and cancellation preserves the connected app',
    (tester) async {
      SharedPreferences.setMockInitialValues({
        'duckling.server': 'https://old.example/',
        'duckling.language': 'en',
      });
      final preferences = await SharedPreferences.getInstance();
      final repositories = <OperationsRepository>[];
      await tester.pumpWidget(
        ServerConnection(
          preferences: preferences,
          apiFactory: (origin) => DucklingApi(
            base: origin.resolve('/api/v1/'),
            client: MockClient(
              (_) async => http.Response('{"settings":{"name":"Café"}}', 200),
            ),
          ),
          connected: (repository, change) {
            if (!repositories.contains(repository)) {
              repositories.add(repository);
            }
            return MaterialApp(home: _ConnectionProbe(change: change));
          },
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Increment'));
      await tester.pumpAndSettle();
      expect(find.text('Counter 1'), findsOneWidget);
      await tester.tap(find.text('Change'));
      await tester.pumpAndSettle();
      expect(
        find.widgetWithText(TextField, 'https://old.example/'),
        findsOneWidget,
      );
      await tester.tap(find.text('Back to POS'));
      await tester.pumpAndSettle();
      expect(find.text('Counter 1'), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
      for (final repository in repositories) {
        await repository.close();
      }
    },
  );
  test('failed server checks retain the current repository, server address and draft', () async {
    SharedPreferences.setMockInitialValues({
      'duckling.pos.cart': 'saved draft',
    });
    final preferences = await SharedPreferences.getInstance();
    final cubit = ServerCubit(
      preferences,
      apiFactory: (origin) => DucklingApi(
        base: origin.resolve('/api/v1/'),
        client: MockClient(
          (request) async => request.url.host == 'old.example'
              ? http.Response(
                  jsonEncode({
                    'settings': {'name': 'Old café'},
                  }),
                  200,
                )
              : http.Response('{}', 500),
        ),
      ),
    );
    await cubit.connect('https://old.example');
    final original = cubit.state.repository!;
    await cubit.connect('https://broken.example');
    expect(cubit.state.repository, same(original));
    expect(cubit.state.error, isNotNull);
    expect(preferences.getString('duckling.server'), 'https://old.example/');
    expect(preferences.getString('duckling.pos.cart'), 'saved draft');
    await original.close();
    await cubit.close();
  });
  test('only a verified different origin signs out and discards the old server draft', () async {
    SharedPreferences.setMockInitialValues({'duckling.pos.cart': 'old basket'});
    final preferences = await SharedPreferences.getInstance(),
        logouts = <String>[];
    final cubit = ServerCubit(
      preferences,
      apiFactory: (origin) => DucklingApi(
        base: origin.resolve('/api/v1/'),
        client: MockClient((request) async {
          if (request.url.path.endsWith('/logout')) {
            logouts.add(request.url.host);
            return http.Response('{}', 200);
          }
          return http.Response(
            jsonEncode({
              'settings': {'name': origin.host},
            }),
            200,
          );
        }),
      ),
    );
    await cubit.connect('https://old.example');
    final previous = cubit.state.repository!;
    await cubit.connect('https://new.example');
    expect(logouts, ['old.example']);
    expect(cubit.state.repository, isNot(same(previous)));
    expect(preferences.getString('duckling.server'), 'https://new.example/');
    expect(preferences.getString('duckling.pos.cart'), isNull);
    await previous.close();
    await cubit.state.repository!.close();
    await cubit.close();
  });
  test(
    'reselecting the same server preserves the session and basket',
    () async {
      SharedPreferences.setMockInitialValues({'duckling.pos.cart': 'basket'});
      final preferences = await SharedPreferences.getInstance();
      var logouts = 0;
      final cubit = ServerCubit(
        preferences,
        apiFactory: (origin) => DucklingApi(
          base: origin.resolve('/api/v1/'),
          client: MockClient((request) async {
            if (request.url.path.endsWith('/logout')) logouts++;
            return http.Response('{"settings":{"name":"Café"}}', 200);
          }),
        ),
      );
      await cubit.connect('https://same.example');
      final previous = cubit.state.repository!;
      await cubit.connect('https://same.example/');
      expect(cubit.state.repository, same(previous));
      expect(logouts, 0);
      expect(preferences.getString('duckling.pos.cart'), 'basket');
      await previous.close();
      await cubit.close();
    },
  );
}

class _ConnectionProbe extends StatefulWidget {
  final VoidCallback change;
  const _ConnectionProbe({required this.change});
  @override
  State<_ConnectionProbe> createState() => _ConnectionProbeState();
}

class _ConnectionProbeState extends State<_ConnectionProbe> {
  int count = 0;
  @override
  Widget build(BuildContext context) => Scaffold(
    body: Column(
      children: [
        Text('Counter $count'),
        TextButton(
          onPressed: () => setState(() => count++),
          child: const Text('Increment'),
        ),
        TextButton(onPressed: widget.change, child: const Text('Change')),
      ],
    ),
  );
}
