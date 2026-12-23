#!/bin/sh
set -eu
# Pass a private staging directory and an unsigned app bundle.
stage=$(cd "$1" && pwd)
app=$2
if [ -z "${DEVELOPER_DIR:-}" ] && [ -x /Applications/Xcode.app/Contents/Developer/usr/bin/actool ]; then
  export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
fi
mkdir -p "$stage/icon"
xcrun actool --compile "$stage/icon" --platform macosx --minimum-deployment-target 12.3 \
  --app-icon Tripper --output-partial-info-plist "$stage/icon.plist" "$PWD/native/mac/Tripper.icon"
cp "$stage/icon/Assets.car" "$app/Contents/Resources/"
plutil -insert CFBundleIconName -string Tripper "$app/Contents/Info.plist"
