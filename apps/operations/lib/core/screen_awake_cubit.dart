import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

class ScreenAwakeState {
  final bool enabled, busy;
  final String? error;
  const ScreenAwakeState(this.enabled, {this.busy = false, this.error});
}

class ScreenAwakeCubit extends Cubit<ScreenAwakeState> {
  final SharedPreferences preferences;
  final Future<void> Function(bool) toggle;
  bool _active = false;
  ScreenAwakeCubit(this.preferences, {Future<void> Function(bool)? driver})
    : toggle = driver ?? ((enabled) => WakelockPlus.toggle(enable: enabled)),
      super(
        ScreenAwakeState(preferences.getBool('duckling.keepAwake') ?? false),
      );

  Future<void> setEnabled(bool enabled) async {
    if (state.busy) return;
    final previous = state.enabled;
    emit(ScreenAwakeState(previous, busy: true));
    try {
      await toggle(enabled && _active);
      await preferences.setBool('duckling.keepAwake', enabled);
      if (!isClosed) emit(ScreenAwakeState(enabled));
    } catch (_) {
      if (!isClosed) {
        emit(
          ScreenAwakeState(
            previous,
            error: 'This browser could not keep the screen awake. Use HTTPS and keep the POS visible.',
          ),
        );
      }
    }
  }

  Future<void> active(bool active) async {
    _active = active;
    try {
      await toggle(active && state.enabled);
    } catch (_) {
      if (!isClosed && state.enabled) {
        emit(
          ScreenAwakeState(
            state.enabled,
            error: 'This browser could not keep the screen awake. Use HTTPS and keep the POS visible.',
          ),
        );
      }
    }
  }

  @override
  Future<void> close() async {
    await toggle(false).catchError((_) {});
    return super.close();
  }
}

class ScreenAwakeGate extends StatefulWidget {
  final bool authenticated;
  final Widget child;
  const ScreenAwakeGate({
    super.key,
    required this.authenticated,
    required this.child,
  });
  @override
  State<ScreenAwakeGate> createState() => _ScreenAwakeGateState();
}

class _ScreenAwakeGateState extends State<ScreenAwakeGate>
    with WidgetsBindingObserver {
  late ScreenAwakeCubit cubit;
  bool foreground = true;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    cubit = context.read<ScreenAwakeCubit>();
    unawaited(cubit.active(widget.authenticated && foreground));
  }

  @override
  void didUpdateWidget(ScreenAwakeGate oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.authenticated != widget.authenticated) {
      unawaited(cubit.active(widget.authenticated && foreground));
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    foreground = state == AppLifecycleState.resumed;
    unawaited(cubit.active(widget.authenticated && foreground));
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    unawaited(cubit.active(false));
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
