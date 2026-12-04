import 'api.dart';

class SubmittedOrder {
  final String id;
  final int number;
  final String? pickupCode;
  const SubmittedOrder({
    required this.id,
    required this.number,
    this.pickupCode,
  });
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
      pickupCode: response['order']['pickupCode'] as String?,
    );
  }
}
