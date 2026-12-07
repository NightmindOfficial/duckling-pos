import 'package:material_ui/material_ui.dart';
import 'package:flutter_svg/flutter_svg.dart';

import 'backend.dart';

class VenueLogo extends StatelessWidget {
  final String path;
  final double width, height;
  final Widget? fallback;
  const VenueLogo({
    super.key,
    required this.path,
    this.width = 60,
    this.height = 48,
    this.fallback,
  });
  @override
  Widget build(BuildContext context) {
    final placeholder =
        fallback ??
        Icon(
          Icons.coffee_outlined,
          size: height * .7,
          color: Theme.of(context).colorScheme.primary,
        );
    if (path.isEmpty) {
      return SizedBox(width: width, height: height, child: placeholder);
    }
    final url = backendOrigin.resolve(path).toString();
    return SizedBox(
      width: width,
      height: height,
      child: path.endsWith('.svg')
          ? SvgPicture.network(
              url,
              fit: BoxFit.contain,
              placeholderBuilder: (_) => placeholder,
              errorBuilder: (_, error, stack) => placeholder,
            )
          : Image.network(
              url,
              fit: BoxFit.contain,
              errorBuilder: (_, error, stack) => placeholder,
            ),
    );
  }
}
