class AppIdentity {
  const AppIdentity._();

  static const appName = 'DarkVibeX';
  static const androidApplicationId = 'com.darkvibex.app';
  // Backend service names are generic on purpose — the real service
  // names never appear in the app.
  static const workerName = 'svc-core';
  static const d1DatabaseName = 'svc-data';
  static const r2BucketName = 'svc-assets';
}
