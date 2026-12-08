import 'package:material_ui/material_ui.dart';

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
    isDark(context) ? const Color(0xffeceef2) : ink;
Color mutedOf(BuildContext context) =>
    isDark(context) ? const Color(0xffb8bac2) : muted;
Color lineOf(BuildContext context) =>
    isDark(context) ? const Color(0xff3d3f46) : line;
Color surfaceOf(BuildContext context) =>
    isDark(context) ? const Color(0xff222328) : Colors.white;
Color softTint(BuildContext context, Color value) =>
    isDark(context) ? Color.lerp(surfaceOf(context), value, .16)! : value;
Color tintText(BuildContext context, Color value) =>
    isDark(context) ? Color.lerp(value, Colors.white, .6)! : value;
ThemeData ducklingTheme([Color accent = green, bool dark = false]) {
  final primary = dark ? Color.lerp(accent, Colors.white, .48)! : accent;
  final generated = ColorScheme.fromSeed(
    seedColor: accent,
    brightness: dark ? Brightness.dark : Brightness.light,
    primary: primary,
    onPrimary: readableOn(primary),
    surface: dark ? const Color(0xff222328) : paper,
    onSurface: dark ? const Color(0xffeceef2) : ink,
    outlineVariant: dark ? const Color(0xff3d3f46) : line,
  );
  final scheme = dark
      ? generated.copyWith(
          surfaceDim: const Color(0xff18191c),
          surfaceBright: const Color(0xff393b42),
          surfaceContainerLowest: const Color(0xff111215),
          surfaceContainerLow: const Color(0xff1c1d21),
          surfaceContainer: const Color(0xff24252a),
          surfaceContainerHigh: const Color(0xff2b2d33),
          surfaceContainerHighest: const Color(0xff35373e),
          onSurfaceVariant: const Color(0xffb8bac2),
          outline: const Color(0xff858891),
          surfaceTint: Colors.transparent,
        )
      : generated;
  final onAccent = readableOn(accent);
  return ThemeData(
    useMaterial3: true,
    brightness: scheme.brightness,
    colorScheme: scheme,
    scaffoldBackgroundColor: dark
        ? const Color(0xff151619)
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
    snackBarTheme: SnackBarThemeData(
      backgroundColor: accent,
      contentTextStyle: TextStyle(color: onAccent, fontSize: 16),
      actionTextColor: onAccent,
      closeIconColor: onAccent,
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
      fillColor: dark ? const Color(0xff292a30) : Colors.white,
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
