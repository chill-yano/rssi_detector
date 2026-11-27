import Cocoa
import FlutterMacOS

class MainFlutterWindow: NSWindow {
  override func awakeFromNib() {
    let flutterViewController = FlutterViewController()
    self.contentViewController = flutterViewController
    self.title = "RSSI Leaf Scanner"

    // Enforce mobile-app window size boundaries on macOS:
    // - Minimum: 375x667 (compact mobile floor; cannot be shrunk smaller)
    // - Default: 430x840 (modern mobile portrait viewport)
    // - Maximum: 560x1040 (keeps mobile/phablet proportions on desktop)
    let visibleFrame = self.screen?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)

    let minW: CGFloat = min(375, visibleFrame.width * 0.9)
    let minH: CGFloat = min(667, visibleFrame.height * 0.85)
    let maxW: CGFloat = min(560, visibleFrame.width * 0.95)
    let maxH: CGFloat = min(1040, visibleFrame.height * 0.96)

    let initialW: CGFloat = min(max(430, minW), maxW)
    let initialH: CGFloat = min(max(840, minH), maxH)

    self.contentMinSize = NSSize(width: minW, height: minH)
    self.contentMaxSize = NSSize(width: maxW, height: maxH)

    // Disable macOS full-screen tiling so the window stays within mobile bounds
    self.collectionBehavior.remove(.fullScreenPrimary)

    self.setContentSize(NSSize(width: initialW, height: initialH))
    self.center()

    RegisterGeneratedPlugins(registry: flutterViewController)

    super.awakeFromNib()
  }
}
