#!/bin/sh
set -eu
# Pass a private staging directory and an unsigned app bundle.
stage=$(cd "$1" && pwd)
app=$2
if [ -n "${TPM_ICON_DEVELOPER_DIR:-}" ]; then
  # A hosted runner can default to Xcode 16. Keep the compiler selection
  # local to the icon step so the Swift and Dock builds stay unchanged.
  export DEVELOPER_DIR="$TPM_ICON_DEVELOPER_DIR"
elif [ -z "${DEVELOPER_DIR:-}" ] && [ -x /Applications/Xcode.app/Contents/Developer/usr/bin/actool ]; then
  export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
fi
xcrun xcodebuild -version
mkdir -p "$stage/icon"
xcrun actool --compile "$stage/icon" --platform macosx --minimum-deployment-target 12.3 \
  --app-icon Tripper --output-partial-info-plist "$stage/icon.plist" "$PWD/native/mac/Tripper.icon"
if [ ! -s "$stage/icon/Assets.car" ]; then
  echo 'Icon Composer did not produce Assets.car. Select Xcode 26 or later with TPM_ICON_DEVELOPER_DIR.' >&2
  exit 1
fi
cp "$stage/icon/Assets.car" "$app/Contents/Resources/"
plutil -insert CFBundleIconName -string Tripper "$app/Contents/Info.plist"
