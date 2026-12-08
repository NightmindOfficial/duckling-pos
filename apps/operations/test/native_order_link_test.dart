import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:duckling_operations/core/browser_native.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const channel = MethodChannel('plugins.flutter.io/url_launcher');
  const receipts = MethodChannel('dev.nightmind.ducklingpos/receipt');
  final calls = <MethodCall>[];
  setUp(() {
    calls.clear();
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(receipts, (call) async {
          calls.add(call);
          return null;
        });
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, (call) async {
          calls.add(call);
          return true;
        });
  });
  tearDown(() {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, null);
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(receipts, null);
  });
  test('receipts open in an app-owned WebView without staff cookies', () async {
    await openExternalOrder(
      Uri.parse('https://pos.example.com/receipt#order-token'),
    );
    final options = calls.single.arguments as Map;
    expect(options['url'], 'https://pos.example.com/receipt#order-token');
    expect(calls.single.method, 'open');
    expect(options.keys, ['url']);
  });
  test('tracking links retain their browser destination', () async {
    await openExternalOrder(
      Uri.parse('https://pos.example.com/track#order-token'),
    );
    expect((calls.single.arguments as Map)['useWebView'], false);
  });
}
