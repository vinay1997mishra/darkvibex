// H5 pages (VIP, Store, games, voice) load from the backend in a WebView,
// so the app stays small and content updates without a new APK.
//
// The content base is stored in fragments (see hidden_url.dart), Saaky-
// style, so the backend address never shows in the app code.
import 'package:material_ui/material_ui.dart';
import 'package:webview_flutter/webview_flutter.dart';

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
    return switch (page) {
      H5Page.vip => '$b/vip/vip.html',
      H5Page.store => '$b/store/store.html',
      H5Page.ludo => '$b/ludo.html',
      H5Page.girlsParty => '$b/girls-party.html',
      H5Page.greedyGirl => '$b/greedy-girl.html',
      H5Page.voice => '$b/engine/room.html',
    };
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

/// A full-screen WebView that opens one H5 page.
///
/// If the page fails to load, [onLoadError] fires so the caller can fall
/// back to the native screen (the bundled app version is kept as backup).
class H5WebViewScreen extends StatefulWidget {
  const H5WebViewScreen({
    super.key,
    required this.page,
    this.onLoadError,
  });

  final H5Page page;
  final VoidCallback? onLoadError;

  @override
  State<H5WebViewScreen> createState() => _H5WebViewScreenState();
}

class _H5WebViewScreenState extends State<H5WebViewScreen> {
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
      )
      ..loadRequest(Uri.parse(H5Urls.urlFor(widget.page)));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Text(H5Urls.titleFor(widget.page)),
      ),
      body: WebViewWidget(controller: _controller),
    );
  }
}
