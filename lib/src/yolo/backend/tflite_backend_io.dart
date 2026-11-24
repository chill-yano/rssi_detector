import 'package:flutter/services.dart';
import 'package:tflite_flutter/tflite_flutter.dart';

class NativeInterpreterWrapper {
  NativeInterpreterWrapper(this._interpreter);

  final Interpreter _interpreter;

  List<int> get inputShape => _interpreter.getInputTensor(0).shape;
  List<int> get outputShape => _interpreter.getOutputTensor(0).shape;

  void run(Object input, Object output) {
    _interpreter.run(input, output);
  }

  void close() {
    _interpreter.close();
  }
}

Future<NativeInterpreterWrapper> loadNativeModel(
  String modelAssetPath, {
  int? threads,
}) async {
  final byteData = await rootBundle.load(modelAssetPath);
  if (byteData.lengthInBytes < 100) {
    throw StateError(
      'The model file at "$modelAssetPath" is empty (${byteData.lengthInBytes} bytes). '
      'Please export your trained YOLOv8n model to TFLite format and place it in $modelAssetPath.',
    );
  }

  final options = InterpreterOptions();
  if (threads != null) {
    options.threads = threads;
  }

  final interpreter = Interpreter.fromBuffer(
    byteData.buffer.asUint8List(byteData.offsetInBytes, byteData.lengthInBytes),
    options: options,
  );

  return NativeInterpreterWrapper(interpreter);
}
