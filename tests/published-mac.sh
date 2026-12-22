#!/bin/sh
# Run after checking and extracting the published Mac archive in build/published.
set -eu
cd "$(dirname "$0")/.."
version=$(node -p 'require("./core.js").version')
out=build/published
old="$out/previous"
mkdir -p "$old"
# Use the 0.2.0 release record and the exact client implementation at its publication.
previous=e6fa5b6ab9effba928fd926737e328c4bc0d984c
git show "$previous:manager-update.json" > "$old/manager-update.json"
for name in Inventory ManagerUpdate ManagerInstall Transfer; do
  git show "$previous:native/mac/$name.swift" > "$old/$name.swift"
done
url="https://github.com/arcadiatripper/tripper-plugin-manager/releases/download/v$version"
win="tripper-plugin-manager-$version-Windows-x64.zip"
curl -fsSL --retry 3 "$url/$win" -o "$out/$win"
node -e '
  const {payload}=require("./tools/announce-update.cjs")
  const fs=require("node:fs"),version=require("./core.js").version
  const expected=fs.readFileSync("tools/releases/"+version+".sha256","utf8")
  process.stdout.write(payload("build/published",expected))
' > "$out/payload.txt"
swiftc -swift-version 5 tests/PublishedMac.swift "$old/Inventory.swift" "$old/ManagerUpdate.swift" \
  "$old/ManagerInstall.swift" "$old/Transfer.swift" -o "$out/test-previous"
"$out/test-previous"
