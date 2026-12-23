#import <AppKit/AppKit.h>

// Dock hosts this class independently of the manager process.
@interface TripperGlassTile : NSView
@property(nonatomic, strong) NSImage *artwork;
@end

@implementation TripperGlassTile
- (BOOL)isOpaque { return NO; }
- (void)drawRect:(NSRect)dirtyRect {
    [[NSColor clearColor] setFill];
    NSRectFillUsingOperation(dirtyRect, NSCompositingOperationCopy);
    [self.artwork drawInRect:self.bounds fromRect:NSZeroRect
                   operation:NSCompositingOperationSourceOver fraction:1.0];
}
@end

@interface TripperDock : NSObject <NSDockTilePlugIn>
@end

@implementation TripperDock
- (void)setDockTile:(NSDockTile *)tile {
    if (!tile) return;
    NSBundle *bundle = [NSBundle bundleForClass:self.class];
    NSURL *url = [bundle URLForResource:@"Tripper" withExtension:@"icns"];
    NSImage *image = url ? [[NSImage alloc] initWithContentsOfURL:url] : nil;
    if (!image.isValid) return;
    TripperGlassTile *view = [[TripperGlassTile alloc] initWithFrame:(NSRect){NSZeroPoint, tile.size}];
    view.artwork = image;
    view.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    tile.contentView = view;
    [tile display];
}
@end
