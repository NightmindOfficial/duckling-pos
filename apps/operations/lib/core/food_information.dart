import 'package:material_ui/material_ui.dart';

import 'models.dart';

class FoodInformation extends StatelessWidget {
  final List<String> tags;
  const FoodInformation({super.key, this.tags = const []});
  @override
  Widget build(BuildContext context) {
    final language = Localizations.localeOf(context).languageCode;
    if (tags.isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(top: 10),
      child: Wrap(
        spacing: 6,
        runSpacing: 6,
        children: [
          for (final id in tags)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: const Color(0xffeaf1e4),
                borderRadius: BorderRadius.circular(20),
              ),
              child: Text(
                foodLabels[id]?[language] ?? id,
                style: const TextStyle(fontSize: 13, color: Color(0xff30513c)),
              ),
            ),
        ],
      ),
    );
  }
}
