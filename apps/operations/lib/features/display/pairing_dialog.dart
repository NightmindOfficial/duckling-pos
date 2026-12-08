import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../core/repository.dart';
import '../../core/l10n.dart';

class PairingDialog extends StatefulWidget {
  const PairingDialog({super.key});
  @override
  State<PairingDialog> createState() => _PairingDialogState();
}

class _PairingDialogState extends State<PairingDialog> {
  String? url, error;
  bool copied = false;
  @override
  void initState() {
    super.initState();
    context
        .read<OperationsRepository>()
        .api
        .createPairing()
        .then((value) {
          if (mounted) setState(() => url = value);
        })
        .catchError((Object e) {
          if (mounted) setState(() => error = e.toString());
        });
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(tr(context, 'Pair a display')),
    content: SizedBox(
      width: 460,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            tr(
              context,
              'Open this single-use link on the display device within 10 minutes.',
            ),
          ),
          const SizedBox(height: 20),
          if (url != null)
            SelectableText(url!)
          else if (error != null)
            Text(error!)
          else
            const Center(child: CircularProgressIndicator()),
        ],
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: Text(tr(context, 'Close')),
      ),
      FilledButton.icon(
        onPressed: url == null
            ? null
            : () async {
                await Clipboard.setData(ClipboardData(text: url!));
                if (mounted) setState(() => copied = true);
              },
        icon: Icon(copied ? Icons.check : Icons.copy),
        label: Text(tr(context, copied ? 'Copied' : 'Copy link')),
      ),
    ],
  );
}
