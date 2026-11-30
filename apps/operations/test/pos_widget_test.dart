import 'dart:io';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:duckling_operations/core/api.dart';
import 'package:duckling_operations/core/order_repository.dart';
import 'package:duckling_operations/core/models.dart';
import 'package:duckling_operations/core/theme.dart';
import 'package:duckling_operations/features/cart/cart_bloc.dart';
import 'package:duckling_operations/features/pos/pos_screen.dart';
import 'cart_bloc_test.dart' show MemoryDraft, product;

void main() {
  testWidgets(
    'applies multiple optional defaults and lets staff remove one before checkout',
    (tester) async {
      final api = DucklingApi(
        base: Uri.parse('http://localhost/api/v1/'),
        client: MockClient((_) async => http.Response('{}', 200)),
      );
      final bloc = CartBloc(RemoteOrderRepository(api), MemoryDraft());
      final configured = Product.fromJson({
        ...product.toJson(),
        'groups': [
          {
            'id': 'extras',
            'name': 'Extras',
            'min': 0,
            'max': 2,
            'options': [
              {
                'id': 'a',
                'name': 'Extra A',
                'price': 50,
                'defaultActive': true,
              },
              {
                'id': 'b',
                'name': 'Extra B',
                'price': 75,
                'defaultActive': true,
              },
            ],
          },
        ],
      });
      final catalog = Catalog.fromJson({
        'products': [configured.toJson()],
        'categories': [],
        'settings': jsonDecode(
          File('test/fixtures/settings.json').readAsStringSync(),
        ),
      });
      await tester.pumpWidget(
        BlocProvider.value(
          value: bloc,
          child: MaterialApp(
            theme: ducklingTheme(),
            locale: const Locale('en'),
            supportedLocales: const [Locale('en')],
            localizationsDelegates: GlobalMaterialLocalizations.delegates,
            home: Scaffold(
              body: ProductDialog(product: configured, catalog: catalog),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Extra A'));
      await tester.pump();
      await tester.tap(find.widgetWithText(FilledButton, 'Add to order'));
      await tester.pump();
      expect(bloc.state.lines.single.optionIds, ['b']);
      expect(bloc.state.lines.single.unitPrice, configured.price + 75);
      await tester.pumpWidget(const SizedBox());
      await tester.runAsync(() async {
        await bloc.close();
        api.close();
      });
    },
  );
  testWidgets('requires milk selection before adding a drink', (tester) async {
    final api = DucklingApi(
      base: Uri.parse('http://localhost/api/v1/'),
      client: MockClient((_) async => http.Response('{}', 200)),
    );
    final bloc = CartBloc(RemoteOrderRepository(api), MemoryDraft());
    final catalog = Catalog.fromJson({
      'products': [product.toJson()],
      'categories': [
        {'id': 'coffee', 'name': 'Coffee', 'sort': 0, 'color': '#e4ebd9'},
      ],
      'settings': jsonDecode(
        File('test/fixtures/settings.json').readAsStringSync(),
      ),
    });
    await tester.pumpWidget(
      BlocProvider.value(
        value: bloc,
        child: MaterialApp(
          theme: ducklingTheme(),
          locale: const Locale('en'),
          supportedLocales: const [Locale('en')],
          localizationsDelegates: GlobalMaterialLocalizations.delegates,
          home: Scaffold(
            body: ProductDialog(product: product, catalog: catalog),
          ),
        ),
      ),
    );
    expect(
      tester
          .widget<FilledButton>(
            find.widgetWithText(FilledButton, 'Add to order'),
          )
          .onPressed,
      isNull,
    );
    await tester.tap(find.text('Oat'));
    await tester.pump();
    expect(
      tester
          .widget<FilledButton>(
            find.widgetWithText(FilledButton, 'Add to order'),
          )
          .onPressed,
      isNotNull,
    );
    await tester.pumpWidget(const SizedBox());
    await tester.runAsync(() async {
      await bloc.close();
      api.close();
    });
  });
}
