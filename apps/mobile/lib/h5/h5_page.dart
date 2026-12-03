// H5 pages (VIP, Store, games, voice) load from the backend in a WebView,
// so the app stays small and content updates without a new APK.
//
// The content base is stored in fragments (see hidden_url.dart), Saaky-
// style, so the backend address never shows in the app code.
import 'dart:convert';

import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../app/app_state.dart';
import '../core/hidden_url.dart';

/// H5 pages the app can open.
enum H5Page {
  vip,
  store,
  ludo,
  girlsParty,
  greedyGirl,
  voice,
}

/// Resolves an [H5Page] to its backend URL.
///
/// The base address is kept encoded so it never appears as readable text
/// in the app. It decodes to the public content base at runtime.
class H5Urls {
  const H5Urls._();

  static String get base => decodeHidden(kHiddenAssetBaseFragments);

  static String urlFor(H5Page page) {
    final String b = base;
    final String path = switch (page) {
      H5Page.vip => '/vip/vip.html',
      H5Page.store => '/store/store.html',
      H5Page.ludo => '/ludo.html',
      H5Page.girlsParty => '/girls-party.html',
      H5Page.greedyGirl => '/greedy-girl.html',
      H5Page.voice => '/engine/room.html',
    };
    // Fresh load every time: H5 lives on the backend (R2) and must update
    // without a new APK. A timestamp makes each load a unique URL, so the
    // WebView never serves a stale cached page (Vinay, 2026-12-03).
    final String t = DateTime.now().millisecondsSinceEpoch.toString();
    return '$b$path?t=$t';
  }

  static String titleFor(H5Page page) {
    return switch (page) {
      H5Page.vip => 'VIP',
      H5Page.store => 'Store',
      H5Page.ludo => 'Ludo',
      H5Page.girlsParty => 'Girls Party',
      H5Page.greedyGirl => 'Greedy Girl',
      H5Page.voice => 'Voice Room',
    };
  }
}

/// A bare H5 WebView (no Scaffold/AppBar) for embedding in an overlay,
/// e.g. a game panel over the live room. The full-screen route below
/// reuses the same widget.
///
/// When [state] is given and the page is the Store, the page gets a
/// `DvxStore` JS bridge so its buttons really buy / equip / send / show
/// the bag through the app's backend (the H5 page never sees the backend
/// address or the session itself). The bridge answers through
/// `window.__dvxStoreResult({...})` in the page.
class H5WebView extends StatefulWidget {
  const H5WebView({
    super.key,
    required this.page,
    this.onLoadError,
    this.state,
  });

  final H5Page page;
  final VoidCallback? onLoadError;
  final AppState? state;

  @override
  State<H5WebView> createState() => _H5WebViewState();
}

class _H5WebViewState extends State<H5WebView> {
  late final WebViewController _controller;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(Colors.transparent)
      ..setNavigationDelegate(
        NavigationDelegate(
          onWebResourceError: (WebResourceError error) {
            if (!_failed) {
              _failed = true;
              widget.onLoadError?.call();
            }
          },
        ),
      );
    if (widget.page == H5Page.store && widget.state != null) {
      _controller.addJavaScriptChannel(
        'DvxStore',
        onMessageReceived: (JavaScriptMessage message) {
          _handleStoreMessage(message.message);
        },
      );
    }
    _controller.loadRequest(Uri.parse(H5Urls.urlFor(widget.page)));
  }

  @override
  void didUpdateWidget(H5WebView oldWidget) {
    super.didUpdateWidget(oldWidget);
    // The controller is created once in initState, so when the overlay
    // switches games (e.g. Greedy Girl -> Girls Party) the WebView must
    // reload — otherwise the old page (and its video) stays on screen
    // under the new title (Vinay, 2026-12-03: Girls Party showed a
    // black broken video player instead of the game).
    if (oldWidget.page != widget.page) {
      _failed = false;
      _controller.loadRequest(Uri.parse(H5Urls.urlFor(widget.page)));
    }
  }

  void _storeResult(Map<String, dynamic> result) {
    if (!mounted) return;
    final String payload = jsonEncode(result);
    _controller.runJavaScript('window.__dvxStoreResult && window.__dvxStoreResult($payload);');
  }

  Future<void> _handleStoreMessage(String raw) async {
    final AppState? state = widget.state;
    if (state == null) return;
    late final Map<String, dynamic> msg;
    try {
      msg = jsonDecode(raw) as Map<String, dynamic>;
    } catch (_) {
      return;
    }
    final String req = (msg['req'] ?? '').toString();
    final String action = (msg['action'] ?? '').toString();
    final String itemId = (msg['item_id'] ?? '').toString();
    final String itemName = (msg['item_name'] ?? '').toString();
    try {
      switch (action) {
        case 'balance':
          await state.refreshWallet(notify: false);
          _storeResult(<String, dynamic>{'req': req, 'ok': true, 'coins': state.coins});
        case 'bag':
          final Map<String, dynamic>? res =
              await state.backend.cosmetics(userId: state.userId);
          final List<dynamic> owned = (res?['owned'] as List<dynamic>?) ?? <dynamic>[];
          _storeResult(<String, dynamic>{'req': req, 'ok': true, 'owned': owned});
        case 'purchase':
          if (itemId.isEmpty) {
            _storeResult(<String, dynamic>{'req': req, 'ok': false, 'error': 'no_item'});
            return;
          }
          final Map<String, dynamic>? bought = await state.backend.purchaseCosmetic(
            userId: state.userId,
            itemId: itemId,
          );
          if (bought?['ok'] == true) {
            await state.backend.equipCosmetic(userId: state.userId, itemId: itemId);
            await state.refreshWallet(notify: false);
            await state.refreshCosmetics(notify: false);
            _storeResult(<String, dynamic>{
              'req': req,
              'ok': true,
              'coins': state.coins,
              'name': itemName,
            });
          } else {
            final String error = (bought?['error'] ?? 'failed').toString();
            if (error == 'already_owned') {
              final Map<String, dynamic>? equipped = await state.backend.equipCosmetic(
                userId: state.userId,
                itemId: itemId,
              );
              await state.refreshCosmetics(notify: false);
              _storeResult(<String, dynamic>{
                'req': req,
                'ok': equipped?['ok'] == true,
                'error': equipped?['ok'] == true ? null : 'equip_failed',
                'already_owned': true,
                'coins': state.coins,
                'name': itemName,
              });
            } else {
              _storeResult(<String, dynamic>{
                'req': req,
                'ok': false,
                'error': error,
                'required_level': bought?['required_level'],
                'coins': state.coins,
                'name': itemName,
              });
            }
          }
        case 'send':
          if (itemId.isEmpty) {
            _storeResult(<String, dynamic>{'req': req, 'ok': false, 'error': 'no_item'});
            return;
          }
          final String? recipient = await _askStoreRecipient(itemName);
          if (recipient == null || recipient.isEmpty || !mounted) return;
          if (recipient == state.userId || recipient == state.customVipId) {
            _storeResult(<String, dynamic>{'req': req, 'ok': false, 'error': 'self_recipient'});
            return;
          }
          final bool confirm = await _confirmStoreSend(itemName, recipient);
          if (!confirm || !mounted) return;
          final Map<String, dynamic>? sent = await state.backend.purchaseCosmetic(
            userId: state.userId,
            itemId: itemId,
            recipientUserId: recipient,
          );
          await state.refreshWallet(notify: false);
          _storeResult(<String, dynamic>{
            'req': req,
            'ok': sent?['ok'] == true,
            'error': sent?['ok'] == true ? null : (sent?['error'] ?? 'failed').toString(),
            'required_level': sent?['required_level'],
            'coins': state.coins,
            'recipient': recipient,
            'name': itemName,
          });
      }
    } catch (_) {
      _storeResult(<String, dynamic>{'req': req, 'ok': false, 'error': 'failed'});
    }
  }

  Future<String?> _askStoreRecipient(String itemName) async {
    final TextEditingController controller = TextEditingController();
    final String? recipient = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text('Send $itemName'),
        content: TextField(
          controller: controller,
          decoration: const InputDecoration(labelText: 'Recipient DarkVibeX ID'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, controller.text.trim()),
            child: const Text('Continue'),
          ),
        ],
      ),
    );
    controller.dispose();
    return recipient;
  }

  Future<bool> _confirmStoreSend(String itemName, String recipient) async {
    final bool? confirm = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Confirm gift'),
        content: Text('Send $itemName to $recipient?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Send'),
          ),
        ],
      ),
    );
    return confirm == true;
  }

  @override
  Widget build(BuildContext context) {
    return WebViewWidget(controller: _controller);
  }
}

/// A full-screen WebView that opens one H5 page.
///
/// If the page fails to load, [onLoadError] fires so the caller can fall
/// back to the native screen (the bundled app version is kept as backup).
class H5WebViewScreen extends StatefulWidget {
  const H5WebViewScreen({
    super.key,
    required this.page,
    this.onLoadError,
    this.state,
  });

  final H5Page page;
  final VoidCallback? onLoadError;
  final AppState? state;

  @override
  State<H5WebViewScreen> createState() => _H5WebViewScreenState();
}

class _H5WebViewScreenState extends State<H5WebViewScreen> {
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(H5Urls.titleFor(widget.page)),
      ),
      body: H5WebView(
        page: widget.page,
        onLoadError: widget.onLoadError,
        state: widget.state,
      ),
    );
  }
}
