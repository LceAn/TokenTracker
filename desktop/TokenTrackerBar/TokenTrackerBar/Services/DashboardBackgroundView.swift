import AppKit

/// 仪表盘窗口底层：macOS 26+ 使用 Liquid Glass（`NSGlassEffectView`）；旧系统用 `NSVisualEffectView`。`NSGlassEffectView` 仅在 Tahoe 运行时存在，故用 `NSClassFromString` 创建，以便 Xcode 16 / 无 macOS 26 SDK 仍可编译。
@MainActor
enum DashboardBackgroundView {

    /// 铺满 contentView 的底层材质（透明 WKWebView 叠在上面）。
    static func makeFullWindowBackground() -> NSView {
        if #available(macOS 26, *) {
            if let glass = makeLiquidGlassBackgroundView() {
                return glass
            }
        }
        return makeClassicVisualEffectBackground()
    }

    // MARK: - macOS 13–25（及 26 上类不可用时）

    private static func makeClassicVisualEffectBackground() -> NSView {
        let visualEffectBackground = NSVisualEffectView()
        visualEffectBackground.translatesAutoresizingMaskIntoConstraints = false
        visualEffectBackground.material = .sidebar
        visualEffectBackground.blendingMode = .withinWindow
        visualEffectBackground.state = .active
        return visualEffectBackground
    }

    // MARK: - macOS 26+ Liquid Glass（运行时类查找，避免链接 26-only 符号）

    private static func makeLiquidGlassBackgroundView() -> NSView? {
        guard let glassClass = NSClassFromString("NSGlassEffectView") as? NSView.Type else {
            return nil
        }
        let glass = glassClass.init(frame: .zero)
        glass.translatesAutoresizingMaskIntoConstraints = false
        if glass.responds(to: NSSelectorFromString("setCornerRadius:")) {
            glass.setValue(NSNumber(value: 0.0), forKey: "cornerRadius")
        }

        let inner = DashboardGlassLegibilityView()
        inner.translatesAutoresizingMaskIntoConstraints = false
        guard glass.responds(to: NSSelectorFromString("setContentView:")) else { return nil }
        glass.setValue(inner, forKey: "contentView")

        NSLayoutConstraint.activate([
            inner.leadingAnchor.constraint(equalTo: glass.leadingAnchor),
            inner.trailingAnchor.constraint(equalTo: glass.trailingAnchor),
            inner.topAnchor.constraint(equalTo: glass.topAnchor),
            inner.bottomAnchor.constraint(equalTo: glass.bottomAnchor),
        ])
        return glass
    }
}

private final class DashboardGlassLegibilityView: NSView {
    // This fork: the transparency of the look the dashboard wears (0…0.9), as
    // the page hands it over the bridge; 0.35 until it does. At 0.35 the tint
    // is what it was before there were themes.
    private static let transparencyKey = "glassTransparency"

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        NotificationCenter.default.addObserver(
            self,
            selector: #selector(storedTransparencyMayHaveChanged(_:)),
            name: UserDefaults.didChangeNotification,
            object: nil
        )
    }

    required init?(coder: NSCoder) {
        fatalError("init(coder:) is not used")
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    private var transparency: CGFloat {
        let defaults = UserDefaults.standard
        guard defaults.object(forKey: Self.transparencyKey) != nil else { return 0.35 }
        return CGFloat(min(max(defaults.double(forKey: Self.transparencyKey), 0), 0.9))
    }

    override func draw(_ dirtyRect: NSRect) {
        let isDark = effectiveAppearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
        // Clearer as the transparency rises: 0.68 in dark and 0.74 in light at 0.35.
        let alpha: CGFloat = isDark
            ? 1 - transparency * (0.32 / 0.35)
            : 1 - transparency * (0.26 / 0.35)
        NSColor.windowBackgroundColor.withAlphaComponent(min(max(alpha, 0.2), 1)).setFill()
        dirtyRect.fill()
    }

    override func viewDidChangeEffectiveAppearance() {
        super.viewDidChangeEffectiveAppearance()
        needsDisplay = true
    }

    @objc private func storedTransparencyMayHaveChanged(_ notification: Notification) {
        needsDisplay = true
    }
}
