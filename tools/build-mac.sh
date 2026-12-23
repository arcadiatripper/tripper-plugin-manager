#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
name="tripper plugin manager.app"
target="build/mac"
mkdir -p "$target"
work=$(mktemp -d "$target/stage.XXXXXX")
app="$work/$name"
resources="$app/Contents/Resources"
mkdir -p "$app/Contents/MacOS" "$resources/assets"
for architecture in arm64 x86_64; do
  swiftc -O -swift-version 5 -warnings-as-errors -module-cache-path "${TMPDIR:-/tmp}/tripper-swift-modules" \
    -target "$architecture-apple-macosx12.3" native/mac/*.swift -o "$work/Manager-$architecture"
done
lipo -create "$work/Manager-arm64" "$work/Manager-x86_64" -output "$app/Contents/MacOS/Manager"
cp index.html app.js panels.js transfers.js report.js boot.js core.js style.css native/mac/Tripper.icns "$resources/"
cp assets/*.woff2 assets/tripper.svg assets/flipper.png assets/OFL.txt assets/catalog.js assets/catalog-ko.js "$resources/assets/"
if [ -f docs/NOTICES.md ]; then cp docs/NOTICES.md "$resources/"; fi
cat > "$app/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>com.tripper.pluginmanager</string>
<key>CFBundleName</key><string>tripper plugin manager</string>
<key>CFBundleDisplayName</key><string>tripper plugin manager</string>
<key>CFBundleExecutable</key><string>Manager</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleDevelopmentRegion</key><string>ko</string>
<key>CFBundleLocalizations</key><array><string>ko</string><string>en</string></array>
<key>CFBundleIconFile</key><string>Tripper.icns</string>
<key>CFBundleVersion</key><string>27</string>
<key>CFBundleShortVersionString</key><string>0.2.1</string>
<key>NSHighResolutionCapable</key><true/>
<key>LSFileQuarantineEnabled</key><true/>
<key>LSMinimumSystemVersion</key><string>12.3</string>
<key>LSApplicationCategoryType</key><string>public.app-category.music</string>
<key>NSDownloadsFolderUsageDescription</key><string>선택한 플러그인의 설치 파일을 다운로드 폴더에 저장합니다.</string>
</dict></plist>
PLIST
sh tools/mac-icon.sh "$work" "$app"
sh tools/mac-dock.sh "$app"
plutil -lint "$app/Contents/Info.plist"
if [ -n "${TPM_SIGN_IDENTITY:-}" ]; then
   codesign --force --sign "$TPM_SIGN_IDENTITY" --timestamp --options runtime "$app"
else
   codesign --force --sign - --options runtime "$app"
fi
codesign --verify --deep --strict --verbose=2 "$app"
lipo -archs "$app/Contents/MacOS/Manager"
# Stage first and retain a backup of the previous local app.
if [ -d "$name" ]; then mv "$name" "$work/previous.app"; fi
mv "$app" "$name"
echo "Built $name"
