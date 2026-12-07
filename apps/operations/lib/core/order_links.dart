import 'package:flutter/foundation.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:material_ui/material_ui.dart';

import 'browser.dart';
import 'repository.dart';

/// Native sessions belong to the app, not the external browser. Open an
/// order-scoped tracking link without transferring the staff session.
Future<void> openOrderLink(
  BuildContext context,
  String id, {
  bool receipt = false,
}) async {
  try {
    if (kIsWeb) {
      if (receipt) {
        openReceipt(id);
      } else {
        openTracking(id);
      }
    } else {
      final url = await context.read<OperationsRepository>().api.orderLink(
        id,
        receipt: receipt,
      );
      await openExternalOrder(url);
    }
  } catch (error) {
    if (context.mounted) {
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(error.toString())));
    }
  }
}
