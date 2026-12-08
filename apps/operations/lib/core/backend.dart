import 'package:flutter/foundation.dart';

/// The selected self-hosted server. Web uses its own origin; native sets this
/// before constructing the API, asset widgets or external links.
Uri backendOrigin = Uri.base;

Uri serverOrigin(String value, {bool allowDevelopmentHttp = kDebugMode}) {
  final raw = value.trim();
  final uri = Uri.tryParse(raw.contains('://') ? raw : 'https://$raw');
  final localDebug =
      allowDevelopmentHttp &&
      uri?.scheme == 'http' &&
      const {'localhost', '127.0.0.1', '::1', '10.0.2.2'}.contains(uri?.host);
  if (uri == null ||
      (uri.scheme != 'https' && !localDebug) ||
      uri.host.isEmpty ||
      uri.userInfo.isNotEmpty ||
      uri.hasQuery ||
      uri.hasFragment ||
      (uri.path.isNotEmpty && uri.path != '/')) {
    throw const FormatException(
      'Enter the HTTPS address of your Duckling POS server.',
    );
  }
  return uri.replace(path: '/', query: null, fragment: null);
}
