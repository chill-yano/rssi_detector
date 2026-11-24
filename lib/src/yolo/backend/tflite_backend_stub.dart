class NativeInterpreterWrapper {
  List<int> get inputShape => [1, 640, 640, 3];
  List<int> get outputShape => [1, 300, 6];

  void run(Object input, Object output) {
    throw UnsupportedError('Native TFLite via dart:ffi is not available on this platform.');
  }

  void close() {}
}

Future<NativeInterpreterWrapper> loadNativeModel(
  String modelAssetPath, {
  int? threads,
}) async {
  throw UnsupportedError(
    'Native TFLite (dart:ffi) is not supported on Web. '
    'To use live on-device YOLOv8n TFLite inference, run on an Android or iOS device.',
  );
}
