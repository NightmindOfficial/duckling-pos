import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import '../../core/l10n.dart';
import '../../core/repository.dart';
import '../../core/session_cubit.dart';
import '../../core/theme.dart';

class ControlsState {
  final bool busy;
  final String? error;
  const ControlsState({this.busy = false, this.error});
}

class ControlsCubit extends Cubit<ControlsState> {
  final OperationsRepository repository;
  ControlsCubit(this.repository) : super(const ControlsState());
  Future<void> guestOrdering(bool enabled) async {
    if (state.busy) return;
    emit(const ControlsState(busy: true));
    try {
      await repository.setGuestOrdering(enabled);
      if (!isClosed) emit(const ControlsState());
    } catch (error) {
      if (!isClosed) emit(ControlsState(error: error.toString()));
    }
  }
}

class ControlsScreen extends StatelessWidget {
  const ControlsScreen({super.key});
  @override
  Widget build(BuildContext context) => BlocProvider(
    create: (_) => ControlsCubit(context.read<OperationsRepository>()),
    child: Builder(
      builder: (context) {
        final snapshot = context.watch<SessionCubit>().state,
            state = context.watch<ControlsCubit>().state;
        final enabled = snapshot.settings?.isOpen ?? false,
            open = snapshot.ordering?.isOpen ?? enabled;
        return ListView(
          padding: const EdgeInsets.all(28),
          children: [
            Text(
              tr(context, 'Operations controls'),
              style: Theme.of(context).textTheme.headlineMedium,
            ),
            const SizedBox(height: 12),
            Text(
              tr(context, 'Adjust the daily operation of your café.'),
              style: TextStyle(color: mutedOf(context)),
            ),
            const SizedBox(height: 28),
            Align(
              alignment: Alignment.centerLeft,
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 720),
                child: Card(
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        SwitchListTile.adaptive(
                          contentPadding: EdgeInsets.zero,
                          title: Text(tr(context, 'Accept new guest orders')),
                          subtitle: Text(
                            tr(
                              context,
                              'Pausing affects guest orders. POS orders remain possible after confirmation.',
                            ),
                          ),
                          value: enabled,
                          onChanged: state.busy
                              ? null
                              : context.read<ControlsCubit>().guestOrdering,
                        ),
                        if (state.busy) const LinearProgressIndicator(),
                        const SizedBox(height: 16),
                        Text(
                          tr(
                            context,
                            open
                                ? 'Guest ordering is open.'
                                : enabled
                                ? 'Guest ordering is enabled, but the opening-hours policy is currently closed.'
                                : 'Guest ordering is paused.',
                          ),
                          style: TextStyle(
                            fontWeight: FontWeight.w600,
                            color: open
                                ? Theme.of(context).colorScheme.primary
                                : mutedOf(context),
                          ),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          tr(
                            context,
                            'Existing orders continue. Your acceptance policy and opening hours remain in effect.',
                          ),
                        ),
                        if (state.error != null)
                          Padding(
                            padding: const EdgeInsets.only(top: 16),
                            child: Text(
                              state.error!,
                              style: TextStyle(
                                color: Theme.of(context).colorScheme.error,
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ],
        );
      },
    ),
  );
}
