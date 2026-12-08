import 'dart:io';
import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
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
    'a tablet product configurator keeps its own scroll position through option changes and touch drags',
    (tester) async {
      tester.view.physicalSize = const Size(1024, 820);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = DucklingApi(
        base: Uri.parse('http://localhost/api/v1/'),
        client: MockClient((_) async => http.Response('{}', 200)),
      );
      final bloc = CartBloc(RemoteOrderRepository(api), MemoryDraft());
      final configured = Product.fromJson({
        ...product.toJson(),
        'groups': List.generate(
          3,
          (group) => {
            'id': 'group-$group',
            'name': 'Group $group',
            'min': 0,
            'max': 1,
            'options': List.generate(
              12,
              (option) => {
                'id': 'option-$group-$option',
                'name': 'Choice $group-$option',
                'price': 0,
              },
            ),
          },
        ),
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
      final scroller = find.byType(SingleChildScrollView).first;
      final view = tester.widget<SingleChildScrollView>(scroller);
      expect(view.primary, isFalse);
      expect(view.controller, isNotNull);
      await tester.drag(scroller, const Offset(0, -320));
      await tester.pumpAndSettle();
      final offset = view.controller!.offset;
      expect(offset, greaterThan(100));
      await tester.drag(scroller, const Offset(0, -320));
      await tester.pumpAndSettle();
      expect(view.controller!.offset, greaterThan(offset));
      await tester.drag(scroller, const Offset(0, 1000));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Choice 0-0'));
      await tester.tap(find.text('Choice 0-0'));
      await tester.pump();
      await tester.drag(scroller, const Offset(0, -320));
      await tester.pumpAndSettle();
      expect(view.controller!.offset, greaterThan(100));
      await tester.pumpWidget(const SizedBox());
      await tester.runAsync(() async {
        await bloc.close();
        api.close();
      });
    },
  );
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
