import 'package:material_ui/material_ui.dart';

import '../../core/accessible_controls.dart';

import '../../core/api.dart';
import '../../core/l10n.dart';
import '../../core/pin_fields.dart';

class AccountDialog extends StatefulWidget {
  final DucklingApi api;
  const AccountDialog({super.key, required this.api});
  @override
  State<AccountDialog> createState() => _AccountDialogState();
}

class _AccountDialogState extends State<AccountDialog> {
  final current = TextEditingController(),
      password = TextEditingController(),
      repeat = TextEditingController();
  bool loading = true, busy = false, pinEnabled = false;
  String tab = 'password', pin = '', username = '', error = '', success = '';
  @override
  void initState() {
    super.initState();
    load();
  }

  Future<void> load() async {
    try {
      final account = await widget.api.request('account');
      if (mounted) {
        setState(() {
          username = account['username'];
          pinEnabled = account['pinEnabled'] == 1;
        });
      }
    } catch (e) {
      if (mounted) setState(() => error = e.toString());
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  @override
  void dispose() {
    current.dispose();
    password.dispose();
    repeat.dispose();
    super.dispose();
  }

  Future<void> save({bool removePin = false}) async {
    setState(() {
      error = '';
      success = '';
    });
    if (current.text.isEmpty) {
      setState(() => error = tr(context, 'Enter your current password.'));
      return;
    }
    if (tab == 'password' &&
        (password.text.length < 12 || password.text != repeat.text)) {
      setState(
        () => error = tr(
          context,
          'Use at least 12 characters and matching passwords.',
        ),
      );
      return;
    }
    if (tab == 'pin' && !removePin && !RegExp(r'^\d{6}$').hasMatch(pin)) {
      setState(() => error = tr(context, 'Enter a six-digit PIN.'));
      return;
    }
    setState(() => busy = true);
    try {
      await widget.api.request(
        tab == 'password' ? 'account/password' : 'account/pin',
        method: 'PUT',
        body: tab == 'password'
            ? {'currentPassword': current.text, 'newPassword': password.text}
            : {'currentPassword': current.text, 'pin': removePin ? null : pin},
      );
      if (!mounted) return;
      setState(() {
        if (tab == 'pin') pinEnabled = !removePin;
        success = tr(
          context,
          tab == 'password'
              ? 'Password changed. Your other sessions were signed out.'
              : removePin
              ? 'PIN removed.'
              : 'PIN updated.',
        );
        pin = '';
      });
      current.clear();
      password.clear();
      repeat.clear();
    } catch (e) {
      if (mounted) setState(() => error = tr(context, e.toString()));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Widget passwordField(
    String label,
    TextEditingController controller, {
    bool isNew = false,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 16),
    child: TextField(
      controller: controller,
      obscureText: true,
      enabled: !busy,
      autofillHints: [
        isNew ? AutofillHints.newPassword : AutofillHints.password,
      ],
      decoration: InputDecoration(labelText: tr(context, label)),
    ),
  );
  @override
  Widget build(BuildContext context) => Dialog(
    child: ConstrainedBox(
      constraints: BoxConstraints(
        maxWidth: 520,
        maxHeight: MediaQuery.sizeOf(context).height * .9,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(24, 18, 12, 16),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        tr(context, 'Account settings'),
                        style: Theme.of(context).textTheme.headlineSmall,
                      ),
                      if (username.isNotEmpty)
                        Text(
                          username,
                          style: Theme.of(context).textTheme.bodyMedium,
                        ),
                    ],
                  ),
                ),
                IconButton(
                  onPressed: busy ? null : () => Navigator.pop(context),
                  icon: const Icon(Icons.close),
                  tooltip: tr(context, 'Close'),
                ),
              ],
            ),
          ),
          Flexible(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 24),
              child: loading
                  ? const Padding(
                      padding: EdgeInsets.all(24),
                      child: Center(child: CircularProgressIndicator()),
                    )
                  : Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        SingleChoiceSegments<String>(
                          segments: [
                            ButtonSegment(
                              value: 'password',
                              label: Text(tr(context, 'Password')),
                              icon: const Icon(Icons.lock_outline),
                            ),
                            ButtonSegment(
                              value: 'pin',
                              label: Text(tr(context, 'PIN')),
                              icon: const Icon(Icons.pin_outlined),
                            ),
                          ],
                          selected: {tab},
                          onSelectionChanged: busy
                              ? null
                              : (values) => setState(() {
                                  tab = values.first;
                                  error = '';
                                  success = '';
                                }),
                        ),
                        const SizedBox(height: 24),
                        passwordField('Current password', current),
                        if (tab == 'password') ...[
                          passwordField('New password', password, isNew: true),
                          passwordField(
                            'Repeat new password',
                            repeat,
                            isNew: true,
                          ),
                        ] else ...[
                          Text(
                            tr(context, pinEnabled ? 'Change PIN' : 'Set PIN'),
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                          const SizedBox(height: 12),
                          PinFields(
                            value: pin,
                            onChanged: (value) => setState(() => pin = value),
                            enabled: !busy,
                          ),
                          const SizedBox(height: 18),
                        ],
                        if (error.isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 16),
                            child: Text(
                              error,
                              style: TextStyle(
                                color: Theme.of(context).colorScheme.error,
                              ),
                            ),
                          ),
                        if (success.isNotEmpty)
                          Container(
                            margin: const EdgeInsets.only(bottom: 16),
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: const Color(0xffe5f7ea),
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Text(
                              success,
                              style: const TextStyle(color: Color(0xff205e37)),
                            ),
                          ),
                      ],
                    ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(24),
            child: Wrap(
              alignment: WrapAlignment.end,
              spacing: 12,
              runSpacing: 10,
              children: [
                if (tab == 'pin' && pinEnabled)
                  TextButton(
                    onPressed: busy ? null : () => save(removePin: true),
                    child: Text(tr(context, 'Remove PIN')),
                  ),
                FilledButton(
                  onPressed: busy || loading ? null : () => save(),
                  child: Text(tr(context, busy ? 'Saving…' : 'Save changes')),
                ),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}
