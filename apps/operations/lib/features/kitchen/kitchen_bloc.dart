import 'dart:async';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:bloc_concurrency/bloc_concurrency.dart';
import '../../core/models.dart';
import '../../core/repository.dart';

class KitchenState {
  final List<Order> orders;
  final bool connected, busy;
  final String? error;
  const KitchenState({
    this.orders = const [],
    this.connected = false,
    this.busy = false,
    this.error,
  });
}

sealed class KitchenEvent {}

class KitchenUpdated extends KitchenEvent {
  final OperationsSnapshot snapshot;
  KitchenUpdated(this.snapshot);
}

class TransitionOrder extends KitchenEvent {
  final Order order;
  final String status;
  TransitionOrder(this.order, this.status);
}

class KitchenBloc extends Bloc<KitchenEvent, KitchenState> {
  final OperationsRepository repository;
  late final StreamSubscription<OperationsSnapshot> _subscription;
  KitchenBloc(this.repository)
    : super(
        KitchenState(
          orders: repository.current.orders,
          connected: repository.current.connected,
        ),
      ) {
    on<KitchenUpdated>(
      (event, emit) => emit(
        KitchenState(
          orders: event.snapshot.orders,
          connected: event.snapshot.connected,
          busy: state.busy,
          error: event.snapshot.error,
        ),
      ),
    );
    on<TransitionOrder>((event, emit) async {
      emit(
        KitchenState(
          orders: state.orders,
          connected: state.connected,
          busy: true,
        ),
      );
      try {
        await repository.transition(event.order, event.status);
        emit(
          KitchenState(
            orders: repository.current.orders,
            connected: repository.current.connected,
          ),
        );
      } catch (error) {
        await repository.refresh();
        emit(
          KitchenState(
            orders: repository.current.orders,
            connected: repository.current.connected,
            error: error.toString(),
          ),
        );
      }
    }, transformer: sequential());
    _subscription = repository.snapshots.listen(
      (snapshot) => add(KitchenUpdated(snapshot)),
    );
  }
  @override
  Future<void> close() async {
    await _subscription.cancel();
    return super.close();
  }
}
