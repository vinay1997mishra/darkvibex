import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../background/message_push_service.dart';
import '../core/app_identity.dart';
import '../infra/app_route_observer.dart';
import '../infra/crash_reporter.dart';
import '../infra/invite_referral_service.dart';
import '../i18n/vybed_localization.dart';
import '../screens/home_shell.dart';
import '../screens/login_screen.dart';
import '../ui/tinni_style.dart';
import 'app_state.dart';

class VybeDApp extends StatefulWidget {
  const VybeDApp({super.key});

  @override
  State<VybeDApp> createState() => _VybeDAppState();
}

class _VybeDAppState extends State<VybeDApp> {
  final AppState state = AppState();
  final MessagePushService messagePush = MessagePushService();
  late final InviteReferralService inviteReferral;

  @override
  void initState() {
    super.initState();
    CrashReporter.configure(
      backend: state.backend,
      userId: () => state.userId,
    );
    state.addListener(_syncMessagePush);
    inviteReferral = InviteReferralService(state);
    unawaited(inviteReferral.initialize());
    unawaited(state.initialize().whenComplete(_syncMessagePush));
  }

  void _syncMessagePush() {
    unawaited(messagePush.sync(state));
  }

  @override
  void dispose() {
    state.removeListener(_syncMessagePush);
    inviteReferral.dispose();
    state.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: AppIdentity.appName,
      debugShowCheckedModeBanner: false,
      theme: buildTinniStyleTheme(),
      navigatorObservers: <NavigatorObserver>[AppRouteObserver()],
      builder: (context, child) => Directionality(
        textDirection: darkVibeXIsRtlLanguage(state.languagePreference.value)
            ? TextDirection.rtl
            : TextDirection.ltr,
        child: AnimatedBuilder(
          animation: state,
          builder: (context, _) {
            final room = state.minimizedRoom;
            return VybeDGlobalBackground(
              child: Stack(
                children: [
                  Positioned.fill(
                    child: child ?? const SizedBox.shrink(),
                  ),
                  if (room != null)
                    Positioned.fill(
                      child: SafeArea(
                        child: MinimizedRoomBubble(
                          state: state,
                          room: room,
                          onResume: state.minimizedRoomResume,
                          onClose: state.minimizedRoomClose,
                        ),
                      ),
                    ),
                ],
              ),
            );
          },
        ),
      ),
      home: AnimatedBuilder(
        animation: state,
        builder: (context, _) {
          if (state.isInitializing) {
            return const Scaffold(
              body: TinniBackground(
                child: Center(child: CircularProgressIndicator()),
              ),
            );
          }
          if (!state.isAuthenticated || state.needsProfileSetup) {
            return LoginScreen(state: state);
          }
          return HomeShell(state: state);
        },
      ),
    );
  }}
