import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import 'l10n.dart';

class PinFields extends StatefulWidget {
  final String value;
  final ValueChanged<String> onChanged;
  final bool enabled;
  final bool showKeyboard, compact;
  const PinFields({
    super.key,
    required this.value,
    required this.onChanged,
    this.enabled = true,
    this.showKeyboard = true,
    this.compact = false,
  });
  @override
  State<PinFields> createState() => _PinFieldsState();
}

class _PinFieldsState extends State<PinFields> {
  final controllers = List.generate(6, (_) => TextEditingController());
  final nodes = List.generate(6, (_) => FocusNode());
  void sync() {
    for (var i = 0; i < 6; i++) {
      final text = i < widget.value.length && widget.value[i] != ' '
          ? widget.value[i]
          : '';
      if (controllers[i].text != text) controllers[i].text = text;
    }
  }

  @override
  void initState() {
    super.initState();
    sync();
  }

  @override
  void didUpdateWidget(PinFields old) {
    super.didUpdateWidget(old);
    if (old.value != widget.value) {
      // Controller notifications also notify the surrounding Form. Publish
      // them after this build rather than rebuilding an ancestor mid-frame.
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) sync();
      });
    }
  }

  @override
  void dispose() {
    for (final c in controllers) {
      c.dispose();
    }
    for (final n in nodes) {
      n.dispose();
    }
    super.dispose();
  }

  void change(int index, String digits) {
    if (digits.length > 1) {
      widget.onChanged(digits.substring(0, digits.length.clamp(0, 6)));
      nodes[(digits.length - 1).clamp(0, 5)].requestFocus();
      return;
    }
    final result = widget.value.padRight(6).split('');
    result[index] = digits.isEmpty ? ' ' : digits;
    widget.onChanged(result.join().trimRight());
    if (digits.isNotEmpty && index < 5) {
      nodes[index + 1].requestFocus();
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(tr(context, 'Your 6-digit PIN')),
      SizedBox(height: widget.compact ? 8 : 12),
      Row(
        children: [
          for (var i = 0; i < 6; i++) ...[
            if (i > 0) const SizedBox(width: 8),
            Expanded(
              child: Focus(
                onKeyEvent: (_, event) {
                  if (event is KeyDownEvent &&
                      event.logicalKey == LogicalKeyboardKey.backspace &&
                      controllers[i].text.isEmpty &&
                      i > 0) {
                    change(i - 1, '');
                    nodes[i - 1].requestFocus();
                    return KeyEventResult.handled;
                  }
                  return KeyEventResult.ignored;
                },
                child: TextFormField(
                  controller: controllers[i],
                  focusNode: nodes[i],
                  enabled: widget.enabled,
                  obscureText: true,
                  textAlign: TextAlign.center,
                  keyboardType: widget.showKeyboard
                      ? TextInputType.number
                      : TextInputType.none,
                  autofillHints: const [],
                  inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                  style: const TextStyle(fontSize: 25),
                  decoration: InputDecoration(
                    contentPadding: EdgeInsets.symmetric(
                      vertical: widget.compact ? 9 : 15,
                    ),
                    counterText: '',
                    semanticCounterText: '${tr(context, 'PIN digit')} ${i + 1}',
                  ),
                  onChanged: (text) => change(i, text),
                  validator: (text) =>
                      text == null || text.isEmpty ? '•' : null,
                ),
              ),
            ),
          ],
        ],
      ),
    ],
  );
}
