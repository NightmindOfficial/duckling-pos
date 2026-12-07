import 'dart:convert';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:duckling_operations/core/api.dart';
import 'package:duckling_operations/core/models.dart';
import 'package:duckling_operations/core/order_repository.dart';
import 'package:duckling_operations/core/repository.dart';
import 'package:duckling_operations/core/session_cubit.dart';
import 'package:duckling_operations/core/theme.dart';
import 'package:duckling_operations/features/cart/cart_bloc.dart';
import 'package:duckling_operations/features/pos/pos_screen.dart';

import 'cart_bloc_test.dart' show MemoryDraft, product;

void main() {
  for (final size in [
    const Size(393, 852),
    const Size(800, 1280),
    const Size(1024, 768),
    const Size(1280, 800),
  ]) {
    testWidgets('POS adapts menu and cart to ${size.width} × ${size.height}', (
      tester,
    ) async {
      tester.view.physicalSize = size;
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = DucklingApi(
        base: Uri.parse('http://localhost/api/v1/'),
        client: MockClient((_) async => http.Response('{}', 200)),
      );
      final catalog = Catalog.fromJson({
        'settings': jsonDecode(
          File('test/fixtures/settings.json').readAsStringSync(),
        ),
        'categories': [
          {'id': 'coffee', 'name': 'Coffee', 'sort': 0, 'color': '#e4ebd9'},
        ],
        'products': [product.toJson()],
      });
      final repository = OperationsRepository(api)
        ..current = OperationsSnapshot(
          catalog: catalog,
          settings: SettingsDto.fromJson(catalog.settings.toJson()),
          connected: true,
        );
      final session = SessionCubit(repository);
      final cart = CartBloc(RemoteOrderRepository(api), MemoryDraft());
      await tester.pumpWidget(
        MultiBlocProvider(
          providers: [
            BlocProvider.value(value: session),
            BlocProvider.value(value: cart),
          ],
          child: MaterialApp(
            theme: ducklingTheme(),
            locale: const Locale('en'),
            supportedLocales: const [Locale('en')],
            localizationsDelegates: GlobalMaterialLocalizations.delegates,
            home: const Scaffold(body: PosScreen()),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      if (size.width < 900) {
        expect(find.text('View order'), findsOneWidget);
        await tester.tap(find.text('View order'));
        await tester.pumpAndSettle();
        expect(find.text('Order'), findsOneWidget);
        expect(tester.takeException(), isNull);
        await tester.tap(find.byTooltip('Close'));
        await tester.pumpAndSettle();
        expect(find.text('View order'), findsOneWidget);
      } else {
        expect(find.text('View order'), findsNothing);
        expect(find.text('Order'), findsOneWidget);
      }
      await tester.pumpWidget(const SizedBox());
      await tester.runAsync(() async {
        await session.close();
        await cart.close();
        await repository.close();
      });
    });
  }
}
