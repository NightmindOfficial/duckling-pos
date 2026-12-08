import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'l10n.dart';

class AppLicenseDialog extends StatefulWidget {
  final DucklingApi api;
  const AppLicenseDialog({super.key, required this.api});
  @override
  State<AppLicenseDialog> createState() => _AppLicenseDialogState();
}

class _AppLicenseDialogState extends State<AppLicenseDialog> {
  String selected = 'license';
  late Future<String> document;
  final scroll = ScrollController();
  @override
  void initState() {
    super.initState();
    document = widget.api.legalDocument(selected);
  }

  void load(String next) {
    setState(() {
      selected = next;
      document = widget.api.legalDocument(next);
    });
    if (scroll.hasClients) scroll.jumpTo(0);
  }

  @override
  void dispose() {
    scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(tr(context, 'License')),
    content: SizedBox(
      width: 720,
      height: math.min(600, MediaQuery.sizeOf(context).height * .6),
      child: Column(
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              ChoiceChip(
                selected: selected == 'license',
                onSelected: (_) => load('license'),
                label: Text(tr(context, 'Project license')),
              ),
              ChoiceChip(
                selected: selected == 'notice',
                onSelected: (_) => load('notice'),
                label: Text(tr(context, 'Third-party notices')),
              ),
            ],
          ),
          const SizedBox(height: 20),
          Expanded(
            child: FutureBuilder<String>(
              future: document,
              builder: (context, snapshot) {
                if (snapshot.hasError) {
                  return Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(tr(context, 'The license could not be loaded.')),
                        const SizedBox(height: 16),
                        OutlinedButton(
                          onPressed: () => load(selected),
                          child: Text(tr(context, 'Try again')),
                        ),
                      ],
                    ),
                  );
                }
                if (!snapshot.hasData) {
                  return const Center(child: CircularProgressIndicator());
                }
                return Scrollbar(
                  controller: scroll,
                  child: SingleChildScrollView(
                    controller: scroll,
                    child: SelectionArea(
                      child: Text(
                        snapshot.data!,
                        style: const TextStyle(fontSize: 15, height: 1.65),
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: Text(tr(context, 'Close')),
      ),
    ],
  );
}
