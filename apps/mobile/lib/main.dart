import 'dart:async';

import 'package:flutter/widgets.dart';

import 'app/vybed_app.dart';
import 'infra/crash_reporter.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  CrashReporter.install();
  runZonedGuarded(
    () => runApp(const VybeDApp()),
    (error, stack) => CrashReporter.report(error.toString(), stack: stack),
  );
}
