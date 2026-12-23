#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p build/mac
node tests/update-fixtures.cjs
test_source=tests/Mac.swift
binary=build/mac/tests
if [ "$#" -eq 1 ] && { [ "$1" = "--live" ] || [ "$1" = "--published" ]; }; then
  test_source=tests/Live.swift
  binary=build/mac/live
  node tests/beta-files.cjs
elif [ "$#" -ne 0 ]; then
  echo "Usage: sh tests/mac.sh [--live|--published]" >&2
  exit 2
fi
swiftc -swift-version 5 -module-cache-path "${TMPDIR:-/tmp}/tripper-swift-modules" "$test_source" native/mac/Transfer.swift native/mac/FlipperInstall.swift tests/Flipper.swift native/mac/Inventory.swift native/mac/Report.swift native/mac/ManagerUpdate.swift native/mac/ManagerInstall.swift -o "$binary"
"$binary" "$@"
