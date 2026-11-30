import 'api.dart';

class SubmittedOrder {
  final String id;
  final int number;
  const SubmittedOrder({required this.id, required this.number});
}

abstract interface class OrderSubmissionRepository {
  Future<SubmittedOrder> submit(Map<String, dynamic> draft, String key);
}

class RemoteOrderRepository implements OrderSubmissionRepository {
  final DucklingApi api;
  RemoteOrderRepository(this.api);
  @override
  Future<SubmittedOrder> submit(Map<String, dynamic> draft, String key) async {
    final response = await api.checkout(draft, key);
    return SubmittedOrder(
      id: response['order']['id'] as String,
      number: response['order']['number'] as int,
    );
  }
}
