#!/bin/sh
# Run after checking and extracting the published Mac archive in build/published.
set -eu
cd "$(dirname "$0")/.."
node tests/published.cjs
out=build/published
old="$out/previous"
swiftc -swift-version 5 tests/PublishedMac.swift "$old/Inventory.swift" "$old/ManagerUpdate.swift" \
  "$old/ManagerInstall.swift" "$old/Transfer.swift" -o "$out/test-previous"
"$out/test-previous"
