import 'package:material_ui/material_ui.dart';

/// Keep exclusive choices exposed as radios, including their checked state.
class SingleChoiceSegments<T> extends StatelessWidget {
  final List<ButtonSegment<T>> segments;
  final Set<T> selected;
  final ValueChanged<Set<T>>? onSelectionChanged;
  final ButtonStyle? style;
  const SingleChoiceSegments({
    super.key,
    required this.segments,
    required this.selected,
    this.onSelectionChanged,
    this.style,
  });
  @override
  Widget build(BuildContext context) => SegmentedButton<T>(
    segments: segments
        .map(
          (segment) => ButtonSegment<T>(
            value: segment.value,
            icon: segment.icon,
            tooltip: segment.tooltip,
            enabled: segment.enabled,
            label: Semantics(
              checked: selected.contains(segment.value),
              inMutuallyExclusiveGroup: true,
              child: segment.label,
            ),
          ),
        )
        .toList(),
    selected: selected,
    onSelectionChanged: onSelectionChanged,
    style: style,
  );
}

/// A changing tooltip must not repeat the accessible name while it is open.
class LabeledIconButton extends StatelessWidget {
  final String tooltip;
  final Widget icon;
  final VoidCallback? onPressed;
  const LabeledIconButton({
    super.key,
    required this.tooltip,
    required this.icon,
    this.onPressed,
  });
  @override
  Widget build(BuildContext context) => Tooltip(
    richMessage: TextSpan(text: tooltip, semanticsLabel: ''),
    excludeFromSemantics: true,
    ignorePointer: true,
    child: MergeSemantics(
      child: Semantics(
        label: tooltip,
        child: IconButton(onPressed: onPressed, icon: icon),
      ),
    ),
  );
}
