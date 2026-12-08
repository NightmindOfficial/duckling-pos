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

class Fixture {
  late final item = Product.fromJson({
    ...product.toJson(),
    'name': 'Counter item',
    'serviceModes': ['dine-in'],
    'groups': [
      {
        'id': 'extras',
        'name': 'Options with longer names',
        'min': 0,
        'max': 2,
        'options': List.generate(
          8,
          (i) => {
            'id': 'extra-$i',
            'name': 'A longer configuration option $i',
            'price': i * 10,
            'available': true,
          },
        ),
      },
    ],
  });
  late final catalog = Catalog.fromJson({
    'settings': {
      ...jsonDecode(File('test/fixtures/settings.json').readAsStringSync())
          as Map<String, dynamic>,
      'orderMethodsEnabled': true,
    },
    'categories': [
      {'id': item.categoryId, 'name': 'Menu', 'sort': 0, 'color': '#e4ebd9'},
    ],
    'products': [item.toJson()],
  });
  late final api = DucklingApi(
    base: Uri.parse('https://example.test/api/v1/'),
    client: MockClient((_) async => http.Response('{}', 200)),
  );
  late final repository = OperationsRepository(api)
    ..current = OperationsSnapshot(
      catalog: catalog,
      settings: SettingsDto.fromJson(catalog.settings.toJson()),
      connected: true,
    );
  late final session = SessionCubit(repository);
  late final cart = CartBloc(RemoteOrderRepository(api), MemoryDraft());
  Widget app(Widget home) => MultiBlocProvider(
    providers: [
      BlocProvider.value(value: session),
      BlocProvider.value(value: cart),
    ],
    child: MaterialApp(
      theme: ducklingTheme(),
      locale: const Locale('en'),
      supportedLocales: const [Locale('en')],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      home: home,
    ),
  );
  Future<void> close(WidgetTester tester) async {
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.runAsync(() async {
      await cart.close();
      await session.close();
      await repository.close();
    });
  }
}

void main() {
  for (final size in [
    const Size(360, 640),
    const Size(393, 852),
    const Size(800, 360),
    const Size(1280, 800),
  ]) {
    testWidgets(
      'configurator uses the available space and survives the keyboard at $size',
      (tester) async {
        tester.view.physicalSize = size;
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        addTearDown(tester.view.resetViewInsets);
        final fixture = Fixture();
        try {
          await tester.pumpWidget(
            fixture.app(
              Builder(
                builder: (context) => Scaffold(
                  body: TextButton(
                    onPressed: () => showDialog<void>(
                      context: context,
                      builder: (_) => ProductDialog(
                        product: fixture.item,
                        catalog: fixture.catalog,
                        serviceMode: 'dine-in',
                      ),
                    ),
                    child: const Text('Configure'),
                  ),
                ),
              ),
            ),
          );
          await tester.tap(find.text('Configure'));
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull);
          final note = find.byType(TextField);
          await tester.ensureVisible(note);
          await tester.tap(note);
          tester.view.viewInsets = FakeViewPadding(
            bottom: size.height < 500 ? 180 : 300,
          );
          await tester.pumpAndSettle();
          await tester.enterText(note, 'Extra hot');
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull);
          expect(tester.widget<TextField>(note).controller!.text, 'Extra hot');
          final action = find.widgetWithText(
            FilledButton,
            size.width < 700 || size.height < 500 ? 'Add' : 'Add to order',
          );
          if (size.height > 500) {
            expect(
              tester.getBottomRight(action).dy,
              lessThanOrEqualTo(size.height - 300 + 1),
            );
          }
        } finally {
          await fixture.close(tester);
        }
      },
    );
  }
  for (final size in [
    const Size(360, 640),
    const Size(393, 852),
    const Size(1280, 800),
  ]) {
    testWidgets(
      'cart keeps items accessible with an order-method warning and keyboard at $size',
      (tester) async {
        tester.view.physicalSize = size;
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        addTearDown(tester.view.resetViewInsets);
        final fixture = Fixture();
        try {
          fixture.cart.add(
            AddLine(
              CartLine(
                id: 'line',
                product: fixture.item,
                quantity: 1,
                optionIds: const [],
                note: '',
              ),
            ),
          );
          fixture.cart.add(SetServiceMode('takeaway'));
          await tester.pumpWidget(
            fixture.app(Scaffold(body: CartSummary(catalog: fixture.catalog))),
          );
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull);
          if (size.width < 700) {
            expect(find.byType(ExpansionTile), findsWidgets);
            expect(
              tester
                  .getRect(find.text('Counter item').first)
                  .overlaps(Offset.zero & size),
              isTrue,
            );
          }
          final note = find.byType(TextFormField);
          await tester.ensureVisible(note);
          await tester.tap(note);
          tester.view.viewInsets = const FakeViewPadding(bottom: 300);
          await tester.pumpAndSettle();
          await tester.enterText(note, 'No plastic lid');
          await tester.pumpAndSettle();
          expect(tester.takeException(), isNull);
          expect(fixture.cart.state.note, 'No plastic lid');
          final submit = find.widgetWithText(FilledButton, 'Submit order');
          expect(tester.widget<FilledButton>(submit).onPressed, isNull);
          expect(
            tester.getBottomRight(submit).dy,
            lessThanOrEqualTo(size.height - 300 + 1),
          );
        } finally {
          await fixture.close(tester);
        }
      },
    );
  }
}
