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
import 'server_welcome.dart';

String initialServerAddress(String? saved, {bool development = kDebugMode}) {
  if (saved != null && saved.trim().isNotEmpty) {
    try {
      return serverOrigin(saved, allowDevelopmentHttp: development).toString();
    } on FormatException {
      if (development) return saved;
    }
  }
  return development ? 'http://10.0.2.2:5173' : '';
}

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
      if (info['setupRequired'] == true) {
        throw const FormatException(
          'This installation needs initial setup. Ask your administrator to finish setup in the browser.',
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
    text: initialServerAddress(widget.preferences.getString('duckling.server')),
  );
  @override
  void initState() {
    super.initState();
    if (widget.preferences.getString('duckling.server')?.isNotEmpty == true &&
        address.text.isNotEmpty) {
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
      if (state.repository == null && !state.busy) {
        WidgetsBinding.instance.addPostFrameCallback(
          (_) => markNativeStartupReady(),
        );
      }
      final editor = MaterialApp(
        title: 'Duckling POS',
        debugShowCheckedModeBanner: false,
        theme: ducklingTheme(green, false),
        locale: Locale(
          widget.preferences.getString('duckling.language') ??
              (WidgetsBinding.instance.platformDispatcher.locale.languageCode ==
                      'de'
                  ? 'de'
                  : 'en'),
        ),
        supportedLocales: const [Locale('de'), Locale('en')],
        localizationsDelegates: GlobalMaterialLocalizations.delegates,
        home: ServerWelcome(
          address: address,
          changing: changing,
          busy: state.busy,
          error: state.error,
          connect: () => unawaited(connect()),
          back: () => setState(() => changing = false),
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
