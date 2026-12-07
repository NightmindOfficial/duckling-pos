import 'core/app_brand.dart';
import 'features/controls/controls_screen.dart';
import 'core/hover_account_menu.dart';
import 'core/license_dialog.dart';
import 'core/connection_overlay.dart';
import 'features/pos/account_dialog.dart';

import 'dart:async';

import 'package:flutter/foundation.dart';

import 'core/server_connection.dart';
import 'core/accessible_controls.dart';

import 'package:material_ui/material_ui.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter/services.dart';

import 'core/venue_logo.dart';
import 'core/models.dart';
import 'core/pin_fields.dart';
import 'core/order_alerts_cubit.dart';

import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'core/api.dart';
import 'core/browser.dart';
import 'core/l10n.dart';
import 'core/repository.dart';
import 'core/order_repository.dart';
import 'core/session_cubit.dart';
import 'core/screen_awake_cubit.dart';
import 'core/theme.dart';
import 'features/cart/cart_bloc.dart';
import 'features/display/display_cubit.dart';
import 'features/display/display_screen.dart';
import 'features/kitchen/kitchen_bloc.dart';
import 'features/kitchen/kitchen_screen.dart';
import 'features/pos/pos_screen.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final preferences = await SharedPreferences.getInstance();
  runApp(
    AppStartup(
      child: kIsWeb
          ? DucklingApp(
              repository: OperationsRepository(DucklingApi()),
              preferences: preferences,
            )
          : ServerConnection(
              preferences: preferences,
              connected: (repository, changeServer) => DucklingApp(
                key: ValueKey(repository.api.base),
                repository: repository,
                preferences: preferences,
                changeServer: changeServer,
              ),
            ),
    ),
  );
}

class DucklingApp extends StatefulWidget {
  final VoidCallback? changeServer;
  final OperationsRepository repository;
  final SharedPreferences preferences;
  const DucklingApp({
    super.key,
    required this.repository,
    required this.preferences,
    this.changeServer,
  });
  @override
  State<DucklingApp> createState() => _DucklingAppState();
}

class _DucklingAppState extends State<DucklingApp> {
  SemanticsHandle? semanticsHandle;
  late String language;
  late String initialFragment;
  bool loading = true;
  String? _accent;
  ThemeData? _theme;
  bool? _dark;
  ThemeData themeFor(String? accent, bool dark) {
    if (_theme == null || accent != _accent || dark != _dark) {
      _accent = accent;
      _dark = dark;
      _theme = ducklingTheme(
        accent == null ? green : productColor(accent),
        dark,
      );
    }
    return _theme!;
  }

  @override
  void initState() {
    super.initState();
    initialFragment = Uri.base.fragment;
    setSoundEnabled(
      widget.preferences.getBool('duckling.soundEnabled') ?? true,
    );
    installSoundUnlock(
      onReady: () {
        if (mounted) setState(() {});
      },
    );
    semanticsHandle = SemanticsBinding.instance.ensureSemantics();
    language = widget.preferences.getString('duckling.language') ?? 'de';
    unawaited(
      widget.repository.start().whenComplete(() {
        if (mounted) {
          setState(() {
            loading = false;
            if (widget.preferences.getString('duckling.language') == null) {
              language =
                  widget.repository.current.catalog?.settings.locale ?? 'de';
            }
          });
        }
      }),
    );
  }

  @override
  void dispose() {
    semanticsHandle?.dispose();
    unawaited(widget.repository.close());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => RepositoryProvider.value(
    value: widget.repository,
    child: MultiBlocProvider(
      providers: [
        BlocProvider(create: (_) => ScreenAwakeCubit(widget.preferences)),
        BlocProvider(create: (_) => SessionCubit(widget.repository)),
        BlocProvider(create: (_) => KitchenBloc(widget.repository)),
        BlocProvider(create: (_) => OrderAlertsCubit(widget.repository)),
        BlocProvider(create: (_) => DisplayCubit(widget.repository)),
        BlocProvider(
          create: (_) => CartBloc(
            RemoteOrderRepository(widget.repository.api),
            PreferencesDraftStorage(widget.preferences),
          ),
        ),
      ],
      child: Builder(
        builder: (context) {
          final appearance = context
              .select<SessionCubit, (String?, String?, bool, String)>(
                (c) => (
                  c.state.settings?.name,
                  c.state.settings?.accentColor,
                  c.state.session?.darkMode ?? false,
                  c.state.settings?.smallLogo ?? '',
                ),
              );
          setBrandIcon(appearance.$4);
          return MaterialApp(
            title: 'Operations · ${appearance.$1 ?? 'POS'}',
            initialRoute: '/',
            debugShowCheckedModeBanner: false,
            theme: themeFor(appearance.$2, appearance.$3),
            locale: Locale(language),
            supportedLocales: const [Locale('de'), Locale('en')],
            localizationsDelegates: GlobalMaterialLocalizations.delegates,
            builder: (context, child) => ScreenAwakeGate(
              authenticated: context.select<SessionCubit, bool>(
                (c) => c.state.session?.kind == 'staff',
              ),
              child: ConnectionOverlay(
                disconnected: context.select<SessionCubit, bool>(
                  (c) => c.state.unreachable,
                ),
                child: kIsWeb
                    ? child!
                    : ColoredBox(
                        color: Theme.of(context).scaffoldBackgroundColor,
                        child: SafeArea(child: child!),
                      ),
              ),
            ),
            home: loading || appearance.$1 == null
                ? const Scaffold(body: Center(child: AppLoading()))
                : OperationsShell(
                    preferences: widget.preferences,
                    initialFragment: initialFragment,
                    language: language,
                    toggleLanguage: () {
                      setState(() => language = language == 'de' ? 'en' : 'de');
                      widget.preferences.setString(
                        'duckling.language',
                        language,
                      );
                    },
                    changeServer: widget.changeServer,
                  ),
          );
        },
      ),
    ),
  );
}

class OperationsShell extends StatefulWidget {
  final VoidCallback? changeServer;
  final SharedPreferences preferences;
  final String initialFragment;
  final String language;
  final VoidCallback toggleLanguage;
  const OperationsShell({
    super.key,
    required this.preferences,
    required this.initialFragment,
    required this.language,
    required this.toggleLanguage,
    this.changeServer,
  });
  @override
  State<OperationsShell> createState() => _OperationsShellState();
}

class _OperationsShellState extends State<OperationsShell> {
  late String mode;
  late bool sound;
  bool immersive = isFullscreen();
  bool savingTheme = false;
  StreamSubscription<bool>? fullscreenSubscription;
  Timer? toastDismiss;
  @override
  void initState() {
    super.initState();
    mode = widget.initialFragment.replaceFirst('/', '');
    sound = widget.preferences.getBool('duckling.soundEnabled') ?? true;
    fullscreenSubscription = fullscreenChanges().listen((value) {
      if (mounted) setState(() => immersive = value);
    });
  }

  Future<void> toggleTheme() async {
    setState(() => savingTheme = true);
    try {
      await context.read<OperationsRepository>().setDarkMode(!isDark(context));
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => savingTheme = false);
    }
  }

  @override
  void dispose() {
    toastDismiss?.cancel();
    fullscreenSubscription?.cancel();
    super.dispose();
  }

  void select(String value) {
    setRoute(value);
    setState(() => mode = value);
  }

  void changeServer() {
    final cart = context.read<CartBloc>().state;
    if (cart.locked) {
      unawaited(
        showDialog<void>(
          context: context,
          builder: (context) => AlertDialog(
            title: Text(tr(context, 'Check the current order first')),
            content: Text(
              tr(
                context,
                'An order is being sent or awaiting confirmation. Resolve it before changing servers so it cannot be submitted to the wrong café.',
              ),
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(context),
                child: Text(tr(context, 'Close')),
              ),
            ],
          ),
        ),
      );
      return;
    }
    widget.changeServer?.call();
  }

  @override
  Widget build(
    BuildContext context,
  ) => BlocBuilder<SessionCubit, OperationsSnapshot>(
    builder: (context, snapshot) {
      if (snapshot.session == null) {
        return LoginScreen(
          changeServer: widget.changeServer == null ? null : changeServer,
          pairingCode: widget.initialFragment.startsWith('/pair/')
              ? widget.initialFragment.substring(6)
              : null,
        );
      }
      if (snapshot.session!.kind == 'display') {
        return const Scaffold(body: DisplayScreen());
      }
      if (mode.startsWith('pair/')) {
        return LoginScreen(pairingCode: mode.substring(5));
      }
      final chef = snapshot.session!.role == 'kitchen';
      final soundLabel = tr(
        context,
        !sound
            ? 'Sound off'
            : soundIsReady()
            ? 'Sound on'
            : 'Tap to enable sound',
      );
      final displayEnabled = snapshot.settings?.pickupDisplayEnabled ?? true;
      final requested = mode == 'display' && !displayEnabled
          ? (chef ? 'kitchen' : 'pos')
          : mode;
      final selected = chef
          ? (requested == 'display' ? 'display' : 'kitchen')
          : [
              'pos',
              'orders',
              'kitchen',
              'display',
              'controls',
            ].contains(requested)
          ? requested
          : 'pos';
      final modes = [
        if (!chef) ('pos', Icons.point_of_sale_outlined, 'New order'),
        if (!chef) ('orders', Icons.receipt_long_outlined, 'Orders'),
        ('kitchen', Icons.coffee_outlined, 'Kitchen'),
        if (displayEnabled) ('display', Icons.tv_outlined, 'Pickup display'),
        if (!chef) ('controls', Icons.tune, 'Operations controls'),
      ];
      final size = MediaQuery.sizeOf(context),
          mobile = size.width < 700,
          extended =
              size.width >= 1280 &&
              snapshot.settings?.appearance.pos.navigation != 'compact';
      final pending = snapshot.orders
          .where((o) => o.status == 'pending' || o.pendingAddition != null)
          .length;
      final kitchenCount = snapshot.orders
          .where((o) => ['accepted', 'preparing', 'ready'].contains(o.status))
          .length;
      int badge(String key) => key == 'orders'
          ? pending
          : key == 'kitchen'
          ? kitchenCount
          : 0;
      if (selected == 'display' && immersive) {
        return const Scaffold(body: DisplayScreen());
      }
      Widget destination((String, IconData, String) item) {
        final active = selected == item.$1;
        return Tooltip(
          excludeFromSemantics: true,
          message: tr(context, item.$3),
          child: Semantics(
            label: tr(context, item.$3),
            button: true,
            selected: active,
            excludeSemantics: true,
            onTap: () => select(item.$1),
            child: InkWell(
              onTap: () => select(item.$1),
              borderRadius: BorderRadius.circular(8),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 180),
                height: 58,
                margin: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                padding: EdgeInsets.symmetric(horizontal: extended ? 16 : 0),
                decoration: BoxDecoration(
                  color: active
                      ? Theme.of(context).colorScheme.primary
                            .withValues(alpha: .12)
                      : Colors.transparent,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Row(
                  mainAxisAlignment: extended
                      ? MainAxisAlignment.start
                      : MainAxisAlignment.center,
                  children: [
                    Badge(
                      isLabelVisible: badge(item.$1) > 0,
                      label: Text('${badge(item.$1)}'),
                      child: Icon(
                        item.$2,
                        color: active
                            ? Theme.of(context).colorScheme.primary
                            : inkOf(context),
                        size: 24,
                      ),
                    ),
                    if (extended) ...[
                      const SizedBox(width: 15),
                      Expanded(
                        child: Text(
                          tr(context, item.$3),
                          maxLines: 1,
                          softWrap: false,
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: active
                                ? FontWeight.w600
                                : FontWeight.w400,
                            color: inkOf(context),
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        );
      }

      final content = Column(
        children: [
          if (selected != 'display')
            Container(
              height: 76,
              padding: EdgeInsets.symmetric(horizontal: mobile ? 14 : 24),
              decoration: BoxDecoration(
                border: Border(bottom: BorderSide(color: lineOf(context))),
              ),
              child: Row(
                children: [
                  if (mobile)
                    Padding(
                      padding: const EdgeInsets.only(right: 10),
                      child: VenueLogo(
                        path: snapshot.settings?.smallLogo ?? '',
                        width: 34,
                        height: 34,
                        fallback: const AppLogo(size: 34),
                      ),
                    ),
                  Expanded(
                    child: Text(
                      snapshot.settings?.name ?? 'POS',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontWeight: FontWeight.w600,
                        fontSize: mobile ? 20 : 25,
                      ),
                    ),
                  ),
                  if (!mobile &&
                      snapshot.settings?.appearance.pos.showClock == true)
                    const Padding(
                      padding: EdgeInsets.only(right: 18),
                      child: StaffClock(),
                    ),
                  if (!mobile) ...[
                    Icon(
                      snapshot.connected ? Icons.circle : Icons.wifi_off,
                      size: 11,
                      color: snapshot.connected
                          ? const Color(0xff3d7452)
                          : const Color(0xff996626),
                    ),
                    const SizedBox(width: 7),
                    Text(
                      tr(
                        context,
                        snapshot.connected ? 'Live' : 'Reconnecting…',
                      ),
                      style: TextStyle(color: mutedOf(context), fontSize: 12),
                    ),
                    const SizedBox(width: 14),
                  ],
                  LabeledIconButton(
                    tooltip: soundLabel,
                    icon: Icon(
                      !sound
                          ? Icons.volume_off_outlined
                          : soundIsReady()
                          ? Icons.volume_up_outlined
                          : Icons.volume_mute_outlined,
                      size: 22,
                    ),
                    onPressed: () async {
                      // Unlock listeners may finish between pressing and
                      // releasing the button. Preserve the original intent.
                      sound = nextSoundEnabled(sound);
                      setSoundEnabled(sound);
                      widget.preferences.setBool(
                        'duckling.soundEnabled',
                        sound,
                      );
                      if (sound) {
                        try {
                          await prepareSound();
                        } catch (_) {}
                      }
                      if (mounted) setState(() {});
                    },
                  ),
                  if (mobile)
                    LabeledIconButton(
                      tooltip: tr(
                        context,
                        isDark(context)
                            ? 'Switch to light mode'
                            : 'Switch to dark mode',
                      ),
                      icon: Icon(
                        isDark(context)
                            ? Icons.light_mode_outlined
                            : Icons.dark_mode_outlined,
                      ),
                      onPressed: savingTheme ? null : toggleTheme,
                    ),
                  HoverAccountMenu(
                    changeServer: widget.changeServer == null
                        ? null
                        : changeServer,
                    license: () => showDialog<void>(
                      context: context,
                      builder: (_) => AppLicenseDialog(
                        api: context.read<OperationsRepository>().api,
                      ),
                    ),
                    username: snapshot.session!.username ?? '',
                    compact: mobile,
                    account: () => showDialog<void>(
                      context: context,
                      builder: (_) => AccountDialog(
                        api: context.read<OperationsRepository>().api,
                      ),
                    ),
                    logout: () =>
                        unawaited(context.read<SessionCubit>().logout()),
                  ),
                ],
              ),
            ),
          Expanded(
            child: switch (selected) {
              'orders' => const KitchenScreen(allOrders: true),
              'kitchen' => const KitchenScreen(),
              'display' => const DisplayScreen(),
              'controls' => ControlsScreen(
                changeServer: widget.changeServer == null ? null : changeServer,
              ),
              _ => const PosScreen(),
            },
          ),
        ],
      );
      return BlocListener<OrderAlertsCubit, OrderAlertsState>(
        listener: (context, state) {
          if (selected == 'display') return;
          final incoming = state.alerts
              .where((alert) => !chef || alert.order.status != 'pending')
              .toList();
          if (incoming.isEmpty) return;
          var alert = incoming.first;
          for (final action in [
            'rejected',
            'cancelled',
            'acceptance-urgent',
            'overdue',
            'acceptance-expiring',
            'expiring',
          ]) {
            final matching = incoming.where((event) => event.action == action);
            if (matching.isNotEmpty) {
              alert = matching.first;
              break;
            }
          }
          final audible = incoming
              .where((event) => !['ready', 'completed'].contains(event.action))
              .toList();
          if (sound && audible.isNotEmpty) {
            playChime(
              audible.any((event) => event.action == 'acceptance-urgent')
                  ? 'acceptance-urgent'
                  : audible.any((event) => event.action == 'overdue')
                  ? 'overdue'
                  : audible.any(
                      (event) => event.action == 'acceptance-expiring',
                    )
                  ? 'acceptance-expiring'
                  : audible.any((event) => event.action == 'expiring')
                  ? 'expiring'
                  : audible.first.action,
            );
          }
          if (selected != 'pos') return;
          toastDismiss?.cancel();
          ScaffoldMessenger.of(context).removeCurrentSnackBar();
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              behavior: SnackBarBehavior.floating,
              duration: const Duration(seconds: 4),
              content: Text(
                '${tr(context, alert.action == 'created'
                    ? 'New order received'
                    : alert.action == 'edited'
                    ? 'Order updated'
                    : alert.action == 'acceptance-expiring'
                    ? 'Acceptance due soon'
                    : alert.action == 'acceptance-urgent'
                    ? 'Acceptance deadline imminent'
                    : alert.action == 'expiring'
                    ? tr(context, 'Order due soon')
                    : alert.action == 'overdue'
                    ? tr(context, 'Order overdue')
                    : statusLabel(alert.order.status))}: ${incoming.map((a) => a.order.pickupLabel).join(' · ')}',
              ),
              action: SnackBarAction(
                label: tr(context, 'View'),
                onPressed: () => select(chef ? 'kitchen' : 'orders'),
              ),
            ),
          );
          toastDismiss = Timer(const Duration(seconds: 4), () {
            if (mounted) ScaffoldMessenger.of(context).hideCurrentSnackBar();
          });
        },
        child: Scaffold(
          bottomNavigationBar: mobile
              ? NavigationBar(
                  height: 70,
                  selectedIndex: modes.indexWhere(
                    (item) => item.$1 == selected,
                  ),
                  onDestinationSelected: (index) => select(modes[index].$1),
                  destinations: [
                    for (final item in modes)
                      NavigationDestination(
                        icon: Badge(
                          isLabelVisible: badge(item.$1) > 0,
                          label: Text('${badge(item.$1)}'),
                          child: Icon(item.$2),
                        ),
                        label: tr(
                          context,
                          item.$1 == 'pos'
                              ? 'POS'
                              : item.$1 == 'display'
                              ? 'Display'
                              : item.$1 == 'controls'
                              ? 'Controls'
                              : item.$3,
                        ),
                      ),
                  ],
                )
              : null,
          body: mobile
              ? content
              : Row(
                  children: [
                    Container(
                      width: extended ? 240 : 80,
                      decoration: BoxDecoration(
                        color: surfaceOf(context),
                        border: Border(
                          right: BorderSide(color: lineOf(context)),
                        ),
                      ),
                      child: Column(
                        children: [
                          const SizedBox(height: 23),
                          VenueLogo(
                            path: snapshot.settings?.smallLogo ?? '',
                            fallback: const AppLogo(size: 50),
                            width: extended ? 150 : 54,
                            height: 50,
                          ),
                          const SizedBox(height: 28),
                          for (final item in modes) destination(item),
                          const Spacer(),
                          if (snapshot.session!.role == 'admin')
                            LabeledIconButton(
                              onPressed: openAdmin,
                              tooltip: tr(context, 'Open administration'),
                              icon: const Icon(Icons.settings_outlined),
                            ),
                          LabeledIconButton(
                            tooltip: tr(
                              context,
                              isDark(context)
                                  ? 'Switch to light mode'
                                  : 'Switch to dark mode',
                            ),
                            icon: Icon(
                              isDark(context)
                                  ? Icons.light_mode_outlined
                                  : Icons.dark_mode_outlined,
                            ),
                            onPressed: savingTheme ? null : toggleTheme,
                          ),
                          TextButton(
                            onPressed: widget.toggleLanguage,
                            child: Text(widget.language.toUpperCase()),
                          ),
                          Padding(
                            padding: const EdgeInsets.only(bottom: 18),
                            child: Text(
                              productVersion,
                              style: TextStyle(
                                fontSize: 10,
                                color: mutedOf(context),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    Expanded(child: content),
                  ],
                ),
        ),
      );
    },
  );
}

class StaffClock extends StatefulWidget {
  const StaffClock({super.key});
  @override
  State<StaffClock> createState() => _StaffClockState();
}

class _StaffClockState extends State<StaffClock> {
  late final Timer timer;
  @override
  void initState() {
    super.initState();
    timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    timer.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    return Text(
      '${now.hour.toString().padLeft(2, '0')}:${now.minute.toString().padLeft(2, '0')}:${now.second.toString().padLeft(2, '0')}',
      style: TextStyle(fontSize: 16, color: mutedOf(context)),
    );
  }
}

class LoginScreen extends StatefulWidget {
  final VoidCallback? changeServer;
  final String? pairingCode;
  const LoginScreen({super.key, this.pairingCode, this.changeServer});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final username = TextEditingController(), password = TextEditingController();
  final form = GlobalKey<FormState>();
  String? error;
  bool busy = false, pinMode = false;
  @override
  void initState() {
    super.initState();
    HardwareKeyboard.instance.addHandler(pinKey);
    if (widget.pairingCode != null) unawaited(pair());
  }

  bool pinKey(KeyEvent event) {
    if (context.read<SessionCubit>().state.unreachable ||
        !pinMode ||
        busy ||
        event is! KeyDownEvent ||
        HardwareKeyboard.instance.isControlPressed ||
        HardwareKeyboard.instance.isMetaPressed ||
        HardwareKeyboard.instance.isAltPressed) {
      return false;
    }
    final char = event.character;
    if (char != null && RegExp(r'^\d$').hasMatch(char)) {
      changePin('${password.text}$char');
      return true;
    }
    if (event.logicalKey == LogicalKeyboardKey.backspace) {
      changePin(
        password.text.isEmpty
            ? ''
            : password.text.substring(0, password.text.length - 1),
      );
      return true;
    }
    if (event.logicalKey == LogicalKeyboardKey.escape) {
      changePin('');
      return true;
    }
    return false;
  }

  void changePin(String value) {
    if (busy) return;
    setState(
      () => password.text = value.length > 6 ? value.substring(0, 6) : value,
    );
    if (RegExp(r'^\d{6}$').hasMatch(password.text)) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && !busy) unawaited(login());
      });
    }
  }

  Future<void> pair() async {
    setState(() => busy = true);
    try {
      await context.read<SessionCubit>().pair(widget.pairingCode!);
      setRoute('display');
    } catch (e) {
      if (mounted) setState(() => error = tr(context, e.toString()));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> login() async {
    if (busy) return;
    if (!form.currentState!.validate()) return;
    setState(() {
      busy = true;
      error = null;
    });
    try {
      if (pinMode) {
        await context.read<SessionCubit>().loginPin(password.text);
      } else {
        await context.read<SessionCubit>().login(username.text, password.text);
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          error = tr(context, e.toString());
          if (pinMode) password.clear();
        });
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  void dispose() {
    HardwareKeyboard.instance.removeHandler(pinKey);
    username.dispose();
    password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(30),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 400),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              VenueLogo(
                path:
                    context.watch<SessionCubit>().state.settings?.smallLogo ??
                    '',
                fallback: const AppLogo(size: 90),
                width: 240,
                height: 90,
              ),
              Text(
                context.watch<SessionCubit>().state.settings?.name ?? 'POS',
                textAlign: TextAlign.center,
                style: const TextStyle(fontFamily: 'Lora', fontSize: 34),
              ),
              const SizedBox(height: 40),
              Text(
                tr(
                  context,
                  widget.pairingCode != null && busy
                      ? 'Pairing display…'
                      : 'Welcome back',
                ),
                style: Theme.of(context).textTheme.headlineLarge,
              ),
              const SizedBox(height: 12),
              Text(
                tr(context, 'A good day starts here.'),
                style: TextStyle(color: mutedOf(context)),
              ),
              const SizedBox(height: 30),
              if (error != null)
                Padding(
                  padding: const EdgeInsets.only(bottom: 20),
                  child: Text(
                    error!,
                    style: const TextStyle(color: Colors.red),
                  ),
                ),
              SingleChoiceSegments<bool>(
                segments: [
                  ButtonSegment(
                    value: false,
                    label: Text(tr(context, 'Password')),
                  ),
                  ButtonSegment(
                    value: true,
                    label: Text(tr(context, 'Quick PIN login')),
                  ),
                ],
                selected: {pinMode},
                onSelectionChanged: (selection) => setState(() {
                  pinMode = selection.first;
                  password.clear();
                  error = null;
                }),
              ),
              const SizedBox(height: 22),
              Form(
                key: form,
                child: Column(
                  children: [
                    if (!pinMode)
                      TextFormField(
                        controller: username,
                        autofillHints: const [AutofillHints.username],
                        decoration: InputDecoration(
                          labelText: tr(context, 'Username'),
                        ),
                        validator: (value) => value == null || value.isEmpty
                            ? tr(context, 'Required')
                            : null,
                      ),
                    const SizedBox(height: 20),
                    if (pinMode)
                      PinFields(
                        value: password.text,
                        enabled: !busy,
                        onChanged: changePin,
                      )
                    else
                      TextFormField(
                        controller: password,
                        onChanged: (_) => setState(() {}),
                        obscureText: true,
                        autofillHints: pinMode
                            ? null
                            : const [AutofillHints.password],
                        keyboardType: pinMode
                            ? TextInputType.number
                            : TextInputType.visiblePassword,
                        inputFormatters: pinMode
                            ? [
                                FilteringTextInputFormatter.digitsOnly,
                                LengthLimitingTextInputFormatter(6),
                              ]
                            : null,
                        decoration: InputDecoration(
                          labelText: tr(
                            context,
                            pinMode ? 'Your 6-digit PIN' : 'Password',
                          ),
                        ),
                        onFieldSubmitted: (_) {
                          if (!busy) unawaited(login());
                        },
                        validator: (value) => value == null || value.isEmpty
                            ? tr(context, 'Required')
                            : null,
                      ),
                  ],
                ),
              ),
              if (pinMode)
                Padding(
                  padding: const EdgeInsets.only(top: 20),
                  child: GridView.count(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    crossAxisCount: 3,
                    childAspectRatio: 1.9,
                    mainAxisSpacing: 10,
                    crossAxisSpacing: 10,
                    children: [
                      for (final key in [
                        '1',
                        '2',
                        '3',
                        '4',
                        '5',
                        '6',
                        '7',
                        '8',
                        '9',
                        'C',
                        '0',
                        'delete',
                      ])
                        OutlinedButton(
                          onPressed: busy
                              ? null
                              : () {
                                  if (key == 'C') {
                                    changePin('');
                                  } else if (key == 'delete') {
                                    if (password.text.isNotEmpty) {
                                      changePin(
                                        password.text.substring(
                                          0,
                                          password.text.length - 1,
                                        ),
                                      );
                                    }
                                  } else if (password.text.length < 6) {
                                    changePin('${password.text}$key');
                                  }
                                },
                          child: key == 'delete'
                              ? Icon(
                                  Icons.backspace_outlined,
                                  semanticLabel: tr(context, 'Delete digit'),
                                )
                              : Text(key, style: const TextStyle(fontSize: 24)),
                        ),
                    ],
                  ),
                ),
              const SizedBox(height: 25),
              FilledButton(
                onPressed:
                    busy ||
                        (pinMode && !RegExp(r'^\d{6}$').hasMatch(password.text))
                    ? null
                    : login,
                child: Text(tr(context, busy ? 'Connecting…' : 'Sign in')),
              ),
              const SizedBox(height: 15),
              TextButton(
                onPressed: openAdmin,
                child: Text(tr(context, 'Open administration')),
              ),
              if (widget.changeServer != null)
                TextButton.icon(
                  onPressed: widget.changeServer,
                  icon: const Icon(Icons.dns_outlined),
                  label: Text(tr(context, 'Change server')),
                ),
              Text(
                productVersion,
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 12, color: mutedOf(context)),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}
