import 'package:flutter/material.dart';
import 'venue_logo.dart';

const ink = Color(0xff213c33);
const green = Color(0xff204f40);
const paper = Color(0xfffaf8f2);
const muted = Color(0xff536258);
const line = Color(0xffe5e7dc);
Color readableOn(Color color) =>
    color.computeLuminance() > .179 ? Colors.black : Colors.white;
bool isDark(BuildContext context) =>
    Theme.of(context).brightness == Brightness.dark;
Color inkOf(BuildContext context) =>
    isDark(context) ? const Color(0xffe6ede8) : ink;
Color mutedOf(BuildContext context) =>
    isDark(context) ? const Color(0xffb3c0b8) : muted;
Color lineOf(BuildContext context) =>
    isDark(context) ? const Color(0xff3d4c44) : line;
Color surfaceOf(BuildContext context) =>
    isDark(context) ? const Color(0xff202a25) : Colors.white;
Color softTint(BuildContext context, Color value) =>
    isDark(context) ? Color.lerp(surfaceOf(context), value, .16)! : value;
Color tintText(BuildContext context, Color value) =>
    isDark(context) ? Color.lerp(value, Colors.white, .6)! : value;
ThemeData ducklingTheme([Color accent = green, bool dark = false]) {
  final primary = dark ? Color.lerp(accent, Colors.white, .48)! : accent;
  final scheme = ColorScheme.fromSeed(
    seedColor: accent,
    brightness: dark ? Brightness.dark : Brightness.light,
    primary: primary,
    onPrimary: readableOn(primary),
    surface: dark ? const Color(0xff202a25) : paper,
    onSurface: dark ? const Color(0xffe6ede8) : ink,
    outlineVariant: dark ? const Color(0xff3d4c44) : line,
  );
  return ThemeData(
    useMaterial3: true,
    brightness: scheme.brightness,
    colorScheme: scheme,
    scaffoldBackgroundColor: dark
        ? const Color(0xff131c17)
        : const Color(0xfff6f7f8),
    fontFamily: 'Roboto',
    textTheme: TextTheme(
      headlineLarge: TextStyle(
        color: scheme.onSurface,
        fontWeight: FontWeight.w500,
        fontSize: 34,
      ),
      headlineSmall: TextStyle(
        color: scheme.onSurface,
        fontWeight: FontWeight.w600,
        fontSize: 23,
      ),
      bodyMedium: TextStyle(color: scheme.onSurface, fontSize: 16),
      bodyLarge: TextStyle(color: scheme.onSurface, fontSize: 16),
    ),
    navigationBarTheme: NavigationBarThemeData(
      labelTextStyle: WidgetStateProperty.all(const TextStyle(fontSize: 12)),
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
        side: BorderSide(color: scheme.outlineVariant),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(9)),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: dark ? const Color(0xff26342b) : Colors.white,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(9),
        borderSide: BorderSide(color: scheme.outlineVariant),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(9),
        borderSide: BorderSide(color: scheme.outlineVariant),
      ),
      contentPadding: const EdgeInsets.all(15),
    ),
    dividerColor: scheme.outlineVariant,
  );
}

Color productColor(String hex) =>
    Color(int.parse('ff${hex.substring(1)}', radix: 16));

class ProductPlaceholder extends StatelessWidget {
  final Color color, accent;
  final String logo;
  const ProductPlaceholder({
    super.key,
    required this.color,
    this.accent = green,
    this.logo = '',
  });
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    decoration: BoxDecoration(
      gradient: LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [
          Color.lerp(Color.lerp(color, accent, .16), Colors.white, .12)!,
          Color.lerp(Color.lerp(color, accent, .48), Colors.white, .22)!,
        ],
      ),
    ),
    child: logo.isEmpty
        ? null
        : LayoutBuilder(
            builder: (context, size) => Center(
              child: VenueLogo(
                path: logo,
                width: size.maxWidth * .5,
                height: size.maxHeight * .6,
              ),
            ),
          ),
  );
}
