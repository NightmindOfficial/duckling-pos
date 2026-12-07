import 'app_brand.dart';

import 'dart:async';

import 'package:flutter/foundation.dart';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'backend.dart';
import 'repository.dart';
import 'theme.dart';
import 'l10n.dart';

class ServerState {
  final OperationsRepository? repository;
  final bool busy;
  final String? error;
  const ServerState({this.repository, this.busy = false, this.error});
}

class ServerCubit extends Cubit<ServerState> {
  final SharedPreferences preferences;
  final DucklingApi Function(Uri) createApi;
  ServerCubit(this.preferences, {DucklingApi Function(Uri)? apiFactory})
    : createApi =
          apiFactory ??
          ((origin) => DucklingApi(base: origin.resolve('/api/v1/'))),
      super(const ServerState());
  Future<void> connect(String address) async {
    if (state.busy) return;
    final previous = state.repository;
    emit(ServerState(repository: previous, busy: true));
    DucklingApi? api;
    try {
      final origin = serverOrigin(address);
      api = createApi(origin);
      final info = await api.request('info');
      if (isClosed) {
        api.close();
        return;
      }
      if (info is! Map ||
          info['settings'] is! Map ||
          info['settings']['name'] is! String) {
        throw const FormatException(
          'This address is not a Duckling POS server.',
        );
      }
      if (previous != null && previous.api.base.origin == origin.origin) {
        api.close();
        emit(ServerState(repository: previous));
        return;
      }
      if (previous != null) {
        // A failed probe must never lose a working session or draft.
        // Switching still works when the old server has become unreachable.
        try {
          await previous.api.logout().timeout(const Duration(seconds: 2));
        } catch (_) {}
        await previous.api.forgetLocalSession();
        await api.forgetLocalSession();
        await preferences.remove('duckling.pos.cart');
      }
      await preferences.setString('duckling.server', origin.toString());
      backendOrigin = origin;
      emit(ServerState(repository: OperationsRepository(api)));
    } catch (error) {
      api?.close();
      if (isClosed) return;
      emit(
        ServerState(
          repository: previous,
          error: error is FormatException ? error.message : 'Could not connect. Check the address and your connection, then try again.',
        ),
      );
    }
  }
}

class ServerConnection extends StatefulWidget {
  final SharedPreferences preferences;
  final Widget Function(OperationsRepository, VoidCallback) connected;
  final DucklingApi Function(Uri)? apiFactory;
  const ServerConnection({
    super.key,
    required this.preferences,
    required this.connected,
    this.apiFactory,
  });
  @override
  State<ServerConnection> createState() => _ServerConnectionState();
}

class _ServerConnectionState extends State<ServerConnection> {
  bool changing = false;
  late final ServerCubit cubit = ServerCubit(
    widget.preferences,
    apiFactory: widget.apiFactory,
  );
  late final address = TextEditingController(
    text:
        widget.preferences.getString('duckling.server') ??
        (kDebugMode ? 'http://10.0.2.2:5173' : ''),
  );
  @override
  void initState() {
    super.initState();
    if (widget.preferences.getString('duckling.server')?.isNotEmpty == true) {
      unawaited(cubit.connect(address.text));
    }
  }

  @override
  void dispose() {
    address.dispose();
    unawaited(cubit.close());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => BlocBuilder<ServerCubit, ServerState>(
    bloc: cubit,
    builder: (context, state) {
      final editor = MaterialApp(
        title: 'Duckling POS',
        debugShowCheckedModeBanner: false,
        theme: ducklingTheme(green, false),
        locale: Locale(
          widget.preferences.getString('duckling.language') ?? 'de',
        ),
        supportedLocales: const [Locale('de'), Locale('en')],
        localizationsDelegates: GlobalMaterialLocalizations.delegates,
        home: Builder(
          builder: (context) => Scaffold(
            body: SafeArea(
              child: Center(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.all(28),
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 480),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (changing)
                          Align(
                            alignment: Alignment.centerLeft,
                            child: TextButton.icon(
                              onPressed: state.busy
                                  ? null
                                  : () => setState(() => changing = false),
                              icon: const Icon(Icons.arrow_back),
                              label: Text(tr(context, 'Back to POS')),
                            ),
                          ),
                        const AppLogo(size: 80),
                        const SizedBox(height: 24),
                        Text(
                          changing
                              ? tr(context, 'Change server')
                              : 'Duckling POS',
                          textAlign: TextAlign.center,
                          style: Theme.of(context).textTheme.headlineMedium,
                        ),
                        const SizedBox(height: 16),
                        Text(
                          tr(
                            context,
                            'Connect to your café’s self-hosted server. Sign in with your staff account on the next screen.',
                          ),
                          textAlign: TextAlign.center,
                        ),
                        const SizedBox(height: 32),
                        if (changing)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 20),
                            child: Text(
                              tr(
                                context,
                                'The current server stays connected until the new address has been verified. Switching signs you out and clears this device’s unsent basket.',
                              ),
                            ),
                          ),
                        TextField(
                          controller: address,
                          enabled: !state.busy,
                          keyboardType: TextInputType.url,
                          autocorrect: false,
                          textInputAction: TextInputAction.go,
                          decoration: InputDecoration(
                            labelText: tr(context, 'Server address'),
                            hintText: kDebugMode
                                ? 'http://10.0.2.2:5173'
                                : 'https://pos.example.com',
                            prefixIcon: const Icon(Icons.dns_outlined),
                          ),
                          onSubmitted: (_) => unawaited(connect()),
                        ),
                        if (kDebugMode)
                          Padding(
                            padding: const EdgeInsets.only(top: 12),
                            child: Text(
                              tr(
                                context,
                                'Emulator: use http://10.0.2.2:5173 to reach npm run dev on your computer. Local HTTP is only available in debug builds.',
                              ),
                              style: const TextStyle(fontSize: 14),
                            ),
                          ),
                        if (state.error != null)
                          Padding(
                            padding: const EdgeInsets.only(top: 16),
                            child: Text(
                              tr(context, state.error!),
                              style: TextStyle(
                                color: Theme.of(context).colorScheme.error,
                              ),
                            ),
                          ),
                        const SizedBox(height: 24),
                        FilledButton.icon(
                          onPressed: state.busy
                              ? null
                              : () => unawaited(connect()),
                          icon: state.busy
                              ? const SizedBox.square(
                                  dimension: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                )
                              : const Icon(Icons.arrow_forward),
                          label: Text(
                            tr(
                              context,
                              state.busy
                                  ? 'Connecting…'
                                  : changing
                                  ? 'Connect and switch'
                                  : 'Connect',
                            ),
                          ),
                        ),
                        const SizedBox(height: 20),
                        Text(
                          tr(
                            context,
                            'Your server address and an encrypted login session are saved on this device. Change the address from the account menu or Operations controls.',
                          ),
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontSize: 14),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      );
      return Stack(
        alignment: Alignment.center,
        fit: StackFit.expand,
        children: [
          if (state.repository != null)
            Offstage(
              offstage: changing,
              child: widget.connected(
                state.repository!,
                () => setState(() {
                  address.text =
                      widget.preferences.getString('duckling.server') ?? '';
                  changing = true;
                }),
              ),
            ),
          if (state.repository == null || changing) editor,
        ],
      );
    },
  );
  Future<void> connect() async {
    await cubit.connect(address.text);
    if (mounted &&
        cubit.state.repository != null &&
        cubit.state.error == null) {
      setState(() => changing = false);
    }
  }
}
