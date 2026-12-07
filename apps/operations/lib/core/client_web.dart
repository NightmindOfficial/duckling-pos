import 'package:http/browser_client.dart';
import 'package:web_socket_channel/web_socket_channel.dart';
import 'package:http/http.dart' as http;

http.Client platformClient(Uri base) => BrowserClient()..withCredentials = true;
Future<void> forgetSession(http.Client client) async {}
WebSocketChannel platformSocket(Uri uri, http.Client client) =>
    WebSocketChannel.connect(uri);
