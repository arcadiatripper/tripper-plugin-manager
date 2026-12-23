#!/bin/sh
set -eu
app=$1
plugin="$app/Contents/PlugIns/TripperDock.docktileplugin"
mkdir -p "$plugin/Contents/MacOS" "$plugin/Contents/Resources"
cp native/mac/DockTile/Info.plist "$plugin/Contents/"
cp native/mac/Tripper.icns "$plugin/Contents/Resources/"
clang -arch arm64 -arch x86_64 -mmacosx-version-min=12.3 -O2 -fobjc-arc -Wall -Werror \
  -fmodules-cache-path="${TMPDIR:-/tmp}/tripper-swift-modules" -bundle -framework AppKit \
  native/mac/DockTile/TripperDock.m -o "$plugin/Contents/MacOS/TripperDock"
plutil -insert NSDockTilePlugIn -string TripperDock.docktileplugin "$app/Contents/Info.plist"
if [ -n "${TPM_SIGN_IDENTITY:-}" ]; then
  codesign --force --sign "$TPM_SIGN_IDENTITY" --timestamp --options runtime "$plugin"
else
  codesign --force --sign - --options runtime "$plugin"
fi
codesign --verify --strict "$plugin"
