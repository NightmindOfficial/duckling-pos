import 'package:flutter/material.dart';

const ink = Color(0xff213c33);
const green = Color(0xff204f40);
const paper = Color(0xfffaf8f2);
const muted = Color(0xff536258);
const line = Color(0xffe5e7dc);
Color readableOn(Color color) =>
    color.computeLuminance() > .179 ? Colors.black : Colors.white;
ThemeData ducklingTheme([Color accent = green]) => ThemeData(
  useMaterial3: true,
  scaffoldBackgroundColor: const Color(0xfff6f7f8),
  colorScheme: ColorScheme.fromSeed(
    seedColor: accent,
    primary: accent,
    onPrimary: readableOn(accent),
    surface: paper,
  ),
  navigationBarTheme: NavigationBarThemeData(
    labelTextStyle: WidgetStateProperty.all(const TextStyle(fontSize: 12)),
  ),
  fontFamily: 'Roboto',
  textTheme: const TextTheme(
    headlineLarge: TextStyle(
      color: ink,
      fontWeight: FontWeight.w500,
      fontSize: 34,
    ),
    headlineSmall: TextStyle(
      color: ink,
      fontWeight: FontWeight.w600,
      fontSize: 23,
    ),
    bodyMedium: TextStyle(color: ink, fontSize: 16),
    bodyLarge: TextStyle(color: ink, fontSize: 16),
  ),
  filledButtonTheme: FilledButtonThemeData(
    style: FilledButton.styleFrom(
      minimumSize: const Size(48, 48),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(9)),
    ),
  ),
  outlinedButtonTheme: OutlinedButtonThemeData(
    style: OutlinedButton.styleFrom(
      minimumSize: const Size(48, 48),
      side: const BorderSide(color: line),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(9)),
    ),
  ),
  inputDecorationTheme: InputDecorationTheme(
    filled: true,
    fillColor: Colors.white,
    border: OutlineInputBorder(
      borderRadius: BorderRadius.circular(9),
      borderSide: const BorderSide(color: line),
    ),
    enabledBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(9),
      borderSide: const BorderSide(color: line),
    ),
    contentPadding: const EdgeInsets.all(15),
  ),
  dividerColor: line,
);
Color productColor(String hex) =>
    Color(int.parse('ff${hex.substring(1)}', radix: 16));

class ProductPlaceholder extends StatelessWidget {
  final Color color;
  const ProductPlaceholder({super.key, required this.color});
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    decoration: BoxDecoration(
      color: Color.lerp(Colors.white, color, .18),
      border: Border(top: BorderSide(color: color, width: 4)),
    ),
    child: Center(
      child: Icon(
        Icons.coffee_outlined,
        size: 38,
        color: ink.withValues(alpha: .7),
      ),
    ),
  );
}

class CupArt extends StatelessWidget {
  final Color color;
  const CupArt({super.key, required this.color});
  @override
  Widget build(BuildContext context) => ColoredBox(
    color: color,
    child: Center(
      child: CustomPaint(size: const Size(150, 110), painter: _CupPainter()),
    ),
  );
}

class _CupPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final scale = size.width / 150;
    canvas.scale(scale);
    canvas.drawOval(
      const Rect.fromLTWH(23, 91, 110, 10),
      Paint()..color = Colors.black.withValues(alpha: .08),
    );
    canvas.drawOval(
      const Rect.fromLTWH(17, 87, 110, 12),
      Paint()..color = const Color(0xffeae6da),
    );
    canvas.drawRRect(
      RRect.fromRectAndRadius(
        const Rect.fromLTWH(105, 34, 30, 37),
        const Radius.circular(15),
      ),
      Paint()
        ..color = const Color(0xfff7f3e8)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 9,
    );
    final cup = Path()
      ..moveTo(30, 31)
      ..lineTo(37, 82)
      ..quadraticBezierTo(72, 104, 106, 82)
      ..lineTo(114, 31)
      ..close();
    canvas.drawPath(cup, Paint()..color = const Color(0xfffaf6ec));
    canvas.drawOval(
      const Rect.fromLTWH(30, 22, 84, 20),
      Paint()..color = const Color(0xffe5e0d5),
    );
    canvas.drawOval(
      const Rect.fromLTWH(36, 27, 72, 12),
      Paint()..color = const Color(0xffa9784e),
    );
    final heart = Path()
      ..moveTo(71, 31)
      ..cubicTo(58, 19, 51, 32, 71, 38)
      ..cubicTo(92, 32, 84, 19, 71, 31);
    canvas.drawPath(heart, Paint()..color = const Color(0xffffefd5));
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
