import 'dart:async';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/models.dart';
import '../../core/repository.dart';

class DisplayState {
  final List<DisplayOrder> orders;
  final bool connected;
  final SettingsDto? settings;
  const DisplayState({
    this.orders = const [],
    this.connected = false,
    this.settings,
  });
}

class DisplayCubit extends Cubit<DisplayState> {
  late final StreamSubscription<OperationsSnapshot> _subscription;
  DisplayCubit(OperationsRepository repository)
    : super(
        DisplayState(
          orders: repository.current.display,
          connected: repository.current.connected,
          settings: repository.current.settings,
        ),
      ) {
    _subscription = repository.snapshots.listen(
      (s) => emit(
        DisplayState(
          orders: s.display,
          connected: s.connected,
          settings: s.settings,
        ),
      ),
    );
  }
  @override
  Future<void> close() async {
    await _subscription.cancel();
    return super.close();
  }
}
