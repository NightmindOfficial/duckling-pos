import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import 'app_brand.dart';
import 'l10n.dart';

const setupGuide =
    'https://github.com/NightmindOfficial/duckling-pos/blob/dev/docs/android.md';

class ServerWelcome extends StatelessWidget {
  final TextEditingController address;
  final bool changing, busy, development;
  final String? error;
  final VoidCallback connect, back;
  const ServerWelcome({
    super.key,
    required this.address,
    required this.changing,
    required this.busy,
    required this.connect,
    required this.back,
    this.error,
    this.development = kDebugMode,
  });

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: brandBackground,
    body: SafeArea(
      child: LayoutBuilder(
        builder: (context, bounds) {
          final wide = bounds.maxWidth >= 900;
          final introduction = Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: wide
                ? CrossAxisAlignment.start
                : CrossAxisAlignment.center,
            children: [
              AppLogo(size: wide ? 112 : 64, transparent: true),
              const SizedBox(height: 20),
              Text(
                changing ? tr(context, 'Change server') : 'Duckling POS',
                textAlign: wide ? TextAlign.left : TextAlign.center,
                style: Theme.of(context).textTheme.headlineLarge
                    ?.copyWith(fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 16),
              Text(
                tr(
                  context,
                  'Enter the address you use to open Duckling POS in a browser.',
                ),
                textAlign: wide ? TextAlign.left : TextAlign.center,
                style: const TextStyle(
                  fontSize: 17,
                  height: 1.5,
                  color: Color(0xff49624f),
                ),
              ),
            ],
          );
          final form = Container(
            padding: EdgeInsets.all(wide ? 30 : 22),
            decoration: BoxDecoration(
              color: const Color(0xfffffcf6),
              border: Border.all(color: const Color(0xffe6e2d6)),
              borderRadius: BorderRadius.circular(20),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  tr(context, 'Connect to server'),
                  style: Theme.of(context).textTheme.titleLarge
                      ?.copyWith(fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 24),
                TextField(
                  controller: address,
                  enabled: !busy,
                  keyboardType: TextInputType.url,
                  autocorrect: false,
                  textInputAction: TextInputAction.go,
                  decoration: InputDecoration(
                    labelText: tr(context, 'Server address'),
                    hintText: 'https://pos.example.com',
                    prefixIcon: const Icon(Icons.link),
                  ),
                  onSubmitted: (_) {
                    if (!busy) connect();
                  },
                ),
                if (error != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 16),
                    child: Text(
                      tr(context, error!),
                      style: TextStyle(
                        color: Theme.of(context).colorScheme.error,
                        fontSize: 16,
                      ),
                    ),
                  ),
                if (changing)
                  Padding(
                    padding: const EdgeInsets.only(top: 16),
                    child: Text(
                      tr(
                        context,
                        'The current server stays connected until the new address has been verified. Switching signs you out and clears this device’s unsent basket.',
                      ),
                      style: const TextStyle(fontSize: 15, height: 1.5),
                    ),
                  ),
                const SizedBox(height: 24),
                FilledButton.icon(
                  onPressed: busy ? null : connect,
                  style: FilledButton.styleFrom(
                    minimumSize: const Size.fromHeight(54),
                  ),
                  icon: busy
                      ? const SizedBox.square(
                          dimension: 20,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.arrow_forward),
                  label: Text(
                    tr(
                      context,
                      busy
                          ? 'Connecting…'
                          : changing
                          ? 'Connect and switch'
                          : 'Connect',
                    ),
                  ),
                ),
                const SizedBox(height: 16),
                Material(
                  color: Colors.transparent,
                  child: ExpansionTile(
                    tilePadding: EdgeInsets.zero,
                    title: Text(
                      tr(context, 'Where do I find the address?'),
                      style: const TextStyle(fontSize: 16),
                    ),
                    children: [
                      Text(
                        tr(
                          context,
                          'Use the same address as the browser version. If you do not know it, ask your team.',
                        ),
                        style: const TextStyle(fontSize: 16, height: 1.5),
                      ),
                      TextButton.icon(
                        onPressed: () async {
                          if (!await launchUrl(
                                Uri.parse(setupGuide),
                                mode: LaunchMode.externalApplication,
                              ) &&
                              context.mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(
                                content: Text(
                                  tr(
                                    context,
                                    'Could not open the setup guide.',
                                  ),
                                ),
                              ),
                            );
                          }
                        },
                        icon: const Icon(Icons.open_in_new, size: 18),
                        label: Text(tr(context, 'Setup guide')),
                      ),
                    ],
                  ),
                ),
                if (development)
                  Container(
                    margin: const EdgeInsets.only(top: 16),
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: const Color(0xffffeded),
                      border: Border.all(color: const Color(0xffe4b7b7)),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          tr(context, 'Development only'),
                          style: const TextStyle(
                            color: Color(0xffa61b29),
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          tr(
                            context,
                            'Emulator: use http://10.0.2.2:5173 to reach npm run dev on your computer. Local HTTP is only available in debug builds.',
                          ),
                          style: const TextStyle(
                            color: Color(0xffa61b29),
                            fontSize: 15,
                            height: 1.5,
                          ),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          );
          return SingleChildScrollView(
            padding: EdgeInsets.symmetric(
              horizontal: wide ? 48 : 20,
              vertical: 24,
            ),
            child: ConstrainedBox(
              constraints: BoxConstraints(
                minHeight: (bounds.maxHeight - 48).clamp(0, double.infinity),
              ),
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 1040),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      if (changing)
                        Align(
                          alignment: Alignment.centerLeft,
                          child: TextButton.icon(
                            onPressed: busy ? null : back,
                            icon: const Icon(Icons.arrow_back),
                            label: Text(tr(context, 'Back to POS')),
                          ),
                        ),
                      if (wide)
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.center,
                          children: [
                            Expanded(child: introduction),
                            const SizedBox(width: 56),
                            Expanded(child: form),
                          ],
                        )
                      else ...[
                        introduction,
                        const SizedBox(height: 28),
                        form,
                      ],
                    ],
                  ),
                ),
              ),
            ),
          );
        },
      ),
    ),
  );
}
