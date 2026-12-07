import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../core/l10n.dart';
import '../../core/repository.dart';
import '../../core/session_cubit.dart';
import '../../core/theme.dart';
import '../../core/browser.dart';
import '../../core/screen_awake_cubit.dart';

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
  final VoidCallback? changeServer;
  const ControlsScreen({super.key, this.changeServer});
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
                        BlocBuilder<ScreenAwakeCubit, ScreenAwakeState>(
                          builder: (context, awake) => Column(
                            children: [
                              SwitchListTile.adaptive(
                                contentPadding: EdgeInsets.zero,
                                title: Text(tr(context, 'Keep screen awake')),
                                subtitle: Text(
                                  tr(
                                    context,
                                    'Keep this device’s display on while the POS is open.',
                                  ),
                                ),
                                value: awake.enabled,
                                onChanged: awake.busy
                                    ? null
                                    : context
                                          .read<ScreenAwakeCubit>()
                                          .setEnabled,
                              ),
                              if (awake.error != null)
                                Text(
                                  tr(context, awake.error!),
                                  style: TextStyle(
                                    color: Theme.of(context).colorScheme.error,
                                  ),
                                ),
                            ],
                          ),
                        ),
                        const Divider(height: 32),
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
                        if (changeServer != null)
                          Padding(
                            padding: const EdgeInsets.only(top: 24),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                SelectableText(
                                  context
                                      .read<OperationsRepository>()
                                      .api
                                      .base
                                      .origin,
                                  style: TextStyle(
                                    color: mutedOf(context),
                                    fontSize: 15,
                                  ),
                                ),
                                const SizedBox(height: 10),
                                OutlinedButton.icon(
                                  onPressed: changeServer,
                                  icon: const Icon(Icons.dns_outlined),
                                  label: Text(tr(context, 'Change server')),
                                ),
                              ],
                            ),
                          ),
                        if (snapshot.session?.role == 'admin')
                          Padding(
                            padding: const EdgeInsets.only(top: 24),
                            child: OutlinedButton.icon(
                              onPressed: openPosAppearance,
                              icon: const Icon(Icons.palette_outlined),
                              label: Text(
                                tr(context, 'POS appearance settings'),
                              ),
                            ),
                          ),
                        if (snapshot.session?.role == 'admin')
                          Padding(
                            padding: const EdgeInsets.only(top: 24),
                            child: OutlinedButton.icon(
                              onPressed: openAdmin,
                              icon: const Icon(
                                Icons.admin_panel_settings_outlined,
                              ),
                              label: Text(tr(context, 'Open administration')),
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
