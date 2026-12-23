import AppKit

/// Draw the transparent artwork directly into the running Dock tile.
/// The signed bundle keeps the separate Icon Composer icon for Finder.
final class GlassDockTile: NSView {
    private let artwork: NSImage

    private init(artwork: NSImage, size: NSSize) {
        self.artwork = artwork
        super.init(frame: NSRect(origin: .zero, size: size))
        autoresizingMask = [.width, .height]
    }

    required init?(coder: NSCoder) { nil }

    override var isOpaque: Bool { false }

    override func draw(_ dirtyRect: NSRect) {
        NSColor.clear.setFill()
        dirtyRect.fill(using: .copy)
        artwork.draw(in: bounds, from: .zero, operation: .sourceOver, fraction: 1)
    }

    static func install(on tile: NSDockTile) {
        guard let url = Bundle.main.url(forResource: "Tripper", withExtension: "icns"),
              let artwork = NSImage(contentsOf: url), artwork.isValid else { return }
        tile.contentView = GlassDockTile(artwork: artwork, size: tile.size)
        tile.display()
    }
}
