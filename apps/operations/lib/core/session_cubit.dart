import 'dart:async';

import 'package:flutter_bloc/flutter_bloc.dart';

import 'repository.dart';
import 'models.dart';

class SessionCubit extends Cubit<OperationsSnapshot> {
  final OperationsRepository repository;
  late final StreamSubscription<OperationsSnapshot> _subscription;
  SessionCubit(this.repository) : super(repository.current) {
    _subscription = repository.snapshots.listen(emit);
  }
  Future<void> login(String username, String password) =>
      repository.login(username, password);
  Future<void> pair(String code) => repository.pair(code);
  Future<void> loginPin(String pin) => repository.loginPin(pin);
  Future<void> availability(Product product, bool available) =>
      repository.availability(product, available);
  Future<void> optionAvailability(
    Product product,
    String optionId,
    bool available,
  ) => repository.optionAvailability(product, optionId, available);
  Future<void> logout() async {
    await repository.api.logout();
    await repository.refresh();
  }

  @override
  Future<void> close() async {
    await _subscription.cancel();
    return super.close();
  }
}
